/**
 * The direct-call shim: expose one `doTask(task)` to your harness in place of
 * the whole tool catalog. The router picks the tool and fills its arguments;
 * the shim runs a `call` through your own executor and hands everything else
 * (`clarify`, `agent`, writes it may not run) back to you.
 */
import type { RouterSession } from "./client.js";
import type { Decision, RouteRequest } from "./types.js";

/** Runs a tool by name. Throw to report a tool error. */
export type Executor = (tool: string, args: Record<string, unknown>) => Promise<unknown>;

/**
 * Which `call` decisions the shim runs itself:
 * - `reads` (default): read tools only; writes come back as `proposed` for the host to confirm.
 * - `all`: every call.
 * - `none`: nothing; every call comes back as `proposed`.
 */
export type ExecutePolicy = "reads" | "all" | "none";

export type TaskOutcome =
  /** The shim ran the call. */
  | { status: "executed"; tool: string; args: Record<string, unknown>; result: unknown; decision: Decision }
  /** The call failed when run. */
  | { status: "failed"; tool: string; args: Record<string, unknown>; error: string; decision: Decision }
  /** A call the shim did not run (policy, or no executor for the tool). The host decides. */
  | { status: "proposed"; tool: string; args: Record<string, unknown>; reason: string; decision: Decision }
  /** A required argument is missing: ask the user `question`. */
  | { status: "clarify"; tool?: string; missing: string[]; question: string; decision: Decision }
  /** No single call does it: let an agent handle the task, starting with `tools`. */
  | { status: "agent"; tools: string[]; reason?: string; decision: Decision };

export interface DoTaskOptions {
  session: RouterSession;
  /** Runs a call; omit to get every call back as `proposed`. */
  execute?: Executor;
  /** Default `reads`. */
  policy?: ExecutePolicy;
  /** Tools the executor can run; others come back as `proposed`. Default: all. */
  canExecute?: (tool: string) => boolean;
}

/** Route `req` and act on the decision. Never throws for a tool error; router errors do throw. */
export async function doTask(req: RouteRequest | string, opts: DoTaskOptions): Promise<TaskOutcome> {
  const request = typeof req === "string" ? { task: req } : req;
  const decision = await opts.session.route(request);
  return act(decision, opts);
}

/** Act on a decision you already have (see `doTask`). */
export async function act(decision: Decision, opts: Omit<DoTaskOptions, "session">): Promise<TaskOutcome> {
  if (decision.decision === "clarify") {
    return {
      status: "clarify",
      tool: decision.tool,
      missing: decision.missing ?? [],
      question: decision.question ?? `What ${decision.missing?.join(", ") || "details"} should I use?`,
      decision,
    };
  }
  if (decision.decision !== "call" || !decision.tool) {
    return { status: "agent", tools: decision.tools ?? [], reason: decision.reason, decision };
  }
  const tool = decision.tool;
  const args = decision.args ?? {};
  const policy = opts.policy ?? "reads";
  const why = !opts.execute
    ? "no executor"
    : opts.canExecute && !opts.canExecute(tool)
      ? "the tool has no executor"
      : policy === "none"
        ? "execution is off"
        : policy === "reads" && decision.kind !== "read"
          ? "writes need confirmation"
          : undefined;
  if (why || !opts.execute) return { status: "proposed", tool, args, reason: why ?? "no executor", decision };
  try {
    return { status: "executed", tool, args, result: await opts.execute(tool, args), decision };
  } catch (err) {
    return { status: "failed", tool, args, error: err instanceof Error ? err.message : String(err), decision };
  }
}
