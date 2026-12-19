/**
 * The tool router as an MCP server (a gateway). It connects to your MCP
 * servers, registers all their tools with the router, and offers the MCP
 * client three tools in their place:
 *
 * - `route_task`: the router picks the tool and fills its arguments. Reads run
 *   at once (by default); writes come back as a proposed call to confirm.
 * - `find_tools`: ranked tools for a query, with their input schemas.
 * - `call_tool`: run any catalog tool by name, e.g. a proposed write or a tool
 *   from `find_tools`.
 *
 * So the client's context holds three tool definitions, not hundreds, and most
 * tasks cost one router call instead of a frontier model's pick.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { RouterSession, ToolRouter, ToolRouterError } from "../client.js";
import { act, type ExecutePolicy, type TaskOutcome } from "../shim.js";
import type { Scope } from "../types.js";
import type { Catalog } from "./catalog.js";
import { rankTools } from "./rank.js";

export const VERSION = "0.4.0";

export interface GatewayOptions {
  /** The catalog, or a promise of it (built in the background while the client connects). */
  catalog: Catalog | Promise<Catalog>;
  router: ToolRouter;
  /** Which routed calls run without confirmation. Default `reads`. */
  execute?: ExecutePolicy;
  scope?: Scope;
  /** Local time for "tomorrow" and the like. Default: the machine's clock and offset. */
  now?: () => string;
  /** How long tools/list waits for the catalog to name the services. Default 15 s. */
  listWaitMs?: number;
}

/** "Connected services: github (26 tools), linear (31 tools)." or "" when there are none. */
export function servicesLine(cat: Catalog): string {
  const parts = Object.entries(cat.summary()).map(([s, n]) => `${s === "host" ? "host tools" : s} (${n} tool${n === 1 ? "" : "s"})`);
  return parts.length ? `Connected services: ${parts.join(", ")}.` : "";
}

/**
 * The gateway's three tools are small (~420 tokens together) and the only way to the routed
 * services, so they ask hosts that defer MCP tools behind a tool search (Claude Code) to load them
 * up front: otherwise the model would have to search for `route_task` before it could route.
 */
const ALWAYS_LOAD = { "anthropic/alwaysLoad": true };

const TOOLS = [
  {
    name: "route_task",
    _meta: ALWAYS_LOAD,
    description:
      "Do one concrete action with the connected tools, described in plain words (e.g. \"list my open PRs in acme/web\", \"email bob@acme.com that the deck is ready\"). The tool router picks the right tool and fills its arguments. Read-only calls run immediately and return their result; a write comes back as a proposed call: check it with the user if needed, then run it with call_tool. If the answer is 'clarify', ask the user the question. If it is 'agent', no single call fits: use find_tools and call_tool step by step.",
    inputSchema: {
      type: "object",
      properties: {
        task: { type: "string", description: "One self-contained task with every value it needs (names, ids, dates)." },
        context: { type: "string", description: "Optional: recent conversation or facts that help fill arguments." },
      },
      required: ["task"],
    },
  },
  {
    name: "find_tools",
    _meta: ALWAYS_LOAD,
    description: "Search the connected tools for a query. Returns the best matches with their input schemas, to use with call_tool.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What you want to do." },
        k: { type: "integer", minimum: 1, maximum: 25, description: "How many tools (default 8)." },
      },
      required: ["query"],
    },
  },
  {
    name: "call_tool",
    _meta: ALWAYS_LOAD,
    description: "Run one connected tool by the name route_task or find_tools gave, with its arguments.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        arguments: { type: "object", description: "The tool's arguments, matching its input schema." },
      },
      required: ["name"],
    },
  },
];

type Content = { type: "text"; text: string } | Record<string, unknown>;
interface ToolResult {
  content: Content[];
  isError?: boolean;
  [k: string]: unknown;
}

const text = (t: string, isError = false): ToolResult => ({ content: [{ type: "text", text: t }], ...(isError ? { isError } : {}) });

/** Build the gateway `Server` (not yet connected to a transport). */
export function createGatewayServer(opts: GatewayOptions): Server {
  const catalog = Promise.resolve(opts.catalog);
  let session: Promise<RouterSession | undefined> | undefined;
  const getSession = () =>
    (session ??= catalog.then((c) => (c.tools.length ? new RouterSession(opts.router, c.tools, { metadata: { client: "toolrouter-mcp" } }) : undefined)));
  const now = opts.now ?? localNow;

  const server = new Server(
    { name: "toolrouter", version: VERSION },
    {
      capabilities: { tools: {} },
      instructions:
        "Tool router gateway. For any action on the user's connected services, call route_task with one plain-words task first; it picks and fills the right tool. Use find_tools + call_tool only when route_task answers 'agent'.",
    },
  );

  // route_task names the services behind it, once the catalog is ready (or after a short wait).
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const cat = await Promise.race([catalog, new Promise<undefined>((r) => setTimeout(() => r(undefined), opts.listWaitMs ?? 15_000).unref())]).catch(() => undefined);
    const services = cat ? servicesLine(cat) : "";
    if (!services) return { tools: TOOLS };
    return { tools: TOOLS.map((t) => (t.name === "route_task" ? { ...t, description: `${t.description}\n\n${services}` } : t)) };
  });

  server.setRequestHandler(CallToolRequestSchema, async (req): Promise<ToolResult> => {
    const args = (req.params.arguments ?? {}) as Record<string, unknown>;
    try {
      const cat = await catalog;
      switch (req.params.name) {
        case "route_task": {
          const task = str(args.task);
          if (!task) return text("route_task needs a task.", true);
          const s = await getSession();
          if (!s) return text(noTools(cat), true);
          const decision = await s.route({ task, context: str(args.context) || undefined, now: now(), scope: opts.scope });
          const outcome = await act(decision, {
            policy: opts.execute ?? "reads",
            canExecute: (name) => !!cat.get(name)?.client,
            execute: (name, a) => callCatalog(cat, name, a),
          });
          return describe(outcome, cat);
        }
        case "find_tools": {
          const query = str(args.query);
          if (!query) return text("find_tools needs a query.", true);
          if (!cat.tools.length) return text(noTools(cat), true);
          const k = Math.min(25, Math.max(1, Number(args.k) || 8));
          // The router's shortlist where the server has one; local BM25 otherwise (Portal has none), which costs nothing.
          const names = opts.router.hasShortlist
            ? (await (await getSession())!.shortlist({ task: query, k, scope: opts.scope })).tools.map((t) => t.name)
            : rankTools(cat.tools, query, k).map((r) => r.tool.name);
          const tools = names.map((name) => {
            const e = cat.get(name);
            return { name, description: e?.tool.description, kind: e?.tool.kind, runnable: !!e?.client, input_schema: e?.tool.parameters };
          });
          return text(JSON.stringify({ tools }, null, 2));
        }
        case "call_tool": {
          const name = str(args.name);
          const e = cat.get(name);
          if (!e) return text(`Unknown tool "${name}". Use find_tools to see the tool names.`, true);
          if (!e.client) return text(`"${name}" is routable but not runnable here: the host has to run it.`, true);
          const a = args.arguments && typeof args.arguments === "object" ? (args.arguments as Record<string, unknown>) : {};
          return (await e.client.callTool({ name: e.remoteName!, arguments: a })) as ToolResult;
        }
        default:
          return text(`Unknown tool "${req.params.name}".`, true);
      }
    } catch (err) {
      return text(errorText(err, opts.router), true);
    }
  });

  return server;
}

async function callCatalog(cat: Catalog, name: string, args: Record<string, unknown>): Promise<unknown> {
  const e = cat.get(name);
  if (!e?.client) throw new Error(`"${name}" cannot be run here`);
  return e.client.callTool({ name: e.remoteName!, arguments: args });
}

function describe(o: TaskOutcome, cat: Catalog): ToolResult {
  const d = o.decision;
  const conf = `confidence ${d.confidence.toFixed(2)}`;
  switch (o.status) {
    case "executed": {
      const r = o.result as ToolResult | undefined;
      const head = { type: "text" as const, text: `Routed to ${o.tool} (${conf}) with ${JSON.stringify(o.args)}. Result:` };
      if (r && Array.isArray(r.content)) return { ...r, content: [head, ...r.content] };
      return { content: [head, { type: "text", text: JSON.stringify(o.result) }] };
    }
    case "failed":
      return text(`Routed to ${o.tool} with ${JSON.stringify(o.args)}, but the call failed: ${o.error}`, true);
    case "proposed":
      return text(
        `Proposed call (${o.reason}; not run): ${JSON.stringify({ name: o.tool, arguments: o.args })}\n` +
          `kind: ${d.kind ?? "unknown"}, ${conf}` +
          (d.inferred?.length ? `, inferred: ${d.inferred.join(", ")}` : "") +
          (cat.get(o.tool)?.client ? `\nTo run it, call call_tool with exactly that name and arguments.` : `\nThe host has to run this tool.`),
      );
    case "clarify":
      return text(`clarify: ${o.question}` + (o.tool ? ` (tool ${o.tool}, missing: ${o.missing.join(", ")})` : ""));
    case "agent": {
      const tools = o.tools.map((n) => {
        const e = cat.get(n);
        return { name: n, description: e?.tool.description, input_schema: e?.tool.parameters };
      });
      return text(
        `agent: no single call does this${d.degraded ? " (the router was degraded)" : ""}${o.reason ? ` (${o.reason})` : ""}. ` +
          `Work through it with call_tool; suggested tools:\n${JSON.stringify(tools, null, 2)}`,
      );
    }
  }
}

function noTools(cat: Catalog): string {
  const failed = cat.failures.map((f) => `- ${f.server}: ${f.error}`).join("\n");
  return (
    "No tools are configured for the tool router. Add MCP servers to .toolrouter.json (or the file TOOLROUTER_CONFIG names)" +
    (failed ? `.\nThese servers failed to connect:\n${failed}` : ".")
  );
}

function errorText(err: unknown, router: ToolRouter): string {
  if (err instanceof ToolRouterError) {
    if (err.code === "network" || err.code === "timeout")
      return `${err.message}. Is the router running? Set TOOLROUTER_URL (now ${router.baseUrl}).`;
    if (err.code === "unauthorized") return "The tool router rejected the API key: set TOOLROUTER_API_KEY to a trk_… key from https://toolrouter.tinyhumans.ai/dashboard (or a ptl_… key if TOOLROUTER_URL is Portal).";
    if (err.code === "insufficient_balance") return "The router account's balance is too low for a routing call: top it up in Portal (https://portal.tinyhumans.ai).";
    if (err.code === "account_frozen" || err.code === "kyc_required") return `The router account cannot make billed calls (${err.code}): see Portal (https://portal.tinyhumans.ai).`;
    if (err.status === 429 || err.code === "router_unavailable") return `The tool router is busy or unavailable (${err.code}); try again shortly.`;
    return `Tool router error (${err.status} ${err.code}): ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Local time as RFC 3339 with the machine's UTC offset, e.g. `2026-12-19T10:05:00+05:30`. */
export function localNow(d = new Date()): string {
  const off = -d.getTimezoneOffset();
  const pad = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${pad(off / 60)}:${pad(off % 60)}`
  );
}
