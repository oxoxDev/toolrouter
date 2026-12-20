/**
 * ToolRouter for LlamaIndex.TS: keep your tools out of the agent's prompt. The agent gets `route_task`
 * (and `find_tools`) as LlamaIndex tools; the router picks the right LlamaIndex tool, fills its arguments
 * and the adapter runs it with your own code. Works with `agent()` from `@llamaindex/workflow`
 * and anything else that takes `BaseToolWithCall[]`.
 */
import type { BaseToolWithCall } from "@llamaindex/core/llms";
import { FunctionTool } from "@llamaindex/core/tools";
import {
  FIND_SCHEMA,
  FIND_TOOLS_DESCRIPTION,
  ROUTE_TASK_DESCRIPTION,
  RoutedToolset,
  TASK_SCHEMA,
  type HiddenTool,
  type RoutedOptions,
  type SavingsTotals,
} from "../routed.js";
import { VERSION } from "../version.js";

export { RoutedToolset, estimateTokens } from "../routed.js";
export type { HiddenTool, RoutedOptions, RouteResult, SavingsTotals } from "../routed.js";

export const CLIENT_NAME = "llamaindex";
/** The package version, sent in `X-ToolRouter-Client` beside the client name. */
export { VERSION };

export interface RouterToolOptions extends RoutedOptions {
  /** Also expose `find_tools`. Default true (`routerTool` never does). */
  findTools?: boolean;
  /** Mark tools as `read` or `write` by name; writes get a stricter confidence cutoff. */
  kinds?: Record<string, "read" | "write">;
}

export interface ToolRouterBundle {
  /** Give these to your agent instead of the original tools. */
  tools: BaseToolWithCall[];
  toolset: RoutedToolset;
  /** Savings so far in this process (est.). */
  stats(): SavingsTotals;
}

/** A LlamaIndex tool as the router sees it. */
export function hide(tool: BaseToolWithCall, kinds: Record<string, "read" | "write"> = {}): HiddenTool {
  const m = tool.metadata as { name: string; description: string; parameters?: Record<string, unknown> };
  return {
    name: m.name,
    description: m.description,
    parameters: m.parameters,
    kind: kinds[m.name],
    run: async (args) => tool.call(args as never),
  };
}

/** Wrap `tools` behind the router: `route_task` (and `find_tools`) as LlamaIndex tools, plus the savings tally. */
export function createToolRouter(tools: BaseToolWithCall[], opts: RouterToolOptions = {}): ToolRouterBundle {
  const find = opts.findTools ?? true;
  const toolset = new RoutedToolset(tools.map((t) => hide(t, opts.kinds)), opts, CLIENT_NAME, VERSION, find);
  const out: BaseToolWithCall[] = [
    FunctionTool.from(
      async ({ task, context }: { task: string; context?: string }) => (await toolset.route(task, context)).text,
      { name: "route_task", description: ROUTE_TASK_DESCRIPTION, parameters: TASK_SCHEMA as never },
    ) as unknown as BaseToolWithCall,
  ];
  if (find) {
    out.push(
      FunctionTool.from(async ({ query }: { query: string }) => toolset.find(query), {
        name: "find_tools",
        description: FIND_TOOLS_DESCRIPTION,
        parameters: FIND_SCHEMA as never,
      }) as unknown as BaseToolWithCall,
    );
  }
  return { tools: out, toolset, stats: () => toolset.stats() };
}

/** `route_task` and `find_tools` over `tools`. */
export function routerTools(tools: BaseToolWithCall[], opts: RouterToolOptions = {}): BaseToolWithCall[] {
  return createToolRouter(tools, opts).tools;
}

/** Just `route_task` over `tools`. */
export function routerTool(tools: BaseToolWithCall[], opts: RouterToolOptions = {}): BaseToolWithCall {
  return createToolRouter(tools, { ...opts, findTools: false }).tools[0]!;
}
