import { describe, expect, it, vi } from "vitest";
import { act } from "../src/shim.js";
import type { Decision } from "../src/types.js";

const base = { confidence: 0.95, backend: "decider", route_id: "rt_1" };
const read: Decision = { ...base, decision: "call", tool: "gh_list", args: { repo: "a/b" }, kind: "read" };
const write: Decision = { ...base, decision: "call", tool: "gh_create", args: { title: "t" }, kind: "write" };

describe("act", () => {
  it("runs a read under the default policy", async () => {
    const execute = vi.fn(async () => "rows");
    const o = await act(read, { execute });
    expect(o).toMatchObject({ status: "executed", tool: "gh_list", result: "rows" });
    expect(execute).toHaveBeenCalledWith("gh_list", { repo: "a/b" });
  });

  it("proposes a write under the default policy and runs it under all", async () => {
    const execute = vi.fn(async () => "done");
    expect(await act(write, { execute })).toMatchObject({ status: "proposed", reason: "writes need confirmation" });
    expect(execute).not.toHaveBeenCalled();
    expect(await act(write, { execute, policy: "all" })).toMatchObject({ status: "executed" });
  });

  it("proposes a call when there is no executor or the tool is not runnable", async () => {
    expect(await act(read, {})).toMatchObject({ status: "proposed", reason: "no executor" });
    expect(await act(read, { execute: async () => 1, canExecute: () => false })).toMatchObject({ status: "proposed" });
    expect(await act(read, { execute: async () => 1, policy: "none" })).toMatchObject({ status: "proposed", reason: "execution is off" });
  });

  it("reports a tool error as failed instead of throwing", async () => {
    const o = await act(read, {
      execute: async () => {
        throw new Error("rate limited");
      },
    });
    expect(o).toMatchObject({ status: "failed", error: "rate limited" });
  });

  it("passes clarify and agent through", async () => {
    expect(await act({ ...base, decision: "clarify", tool: "pay", missing: ["amount"], question: "How much?" }, {})).toMatchObject({
      status: "clarify",
      question: "How much?",
      missing: ["amount"],
    });
    expect(await act({ ...base, decision: "agent", tools: ["a", "b"], degraded: true }, {})).toMatchObject({ status: "agent", tools: ["a", "b"] });
  });
});
