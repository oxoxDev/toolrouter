import { createTool } from "@mastra/core/tools";
import { fakeRouter } from "../kit/index.js";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter, hide, routerTool, routerTools } from "../../src/mastra/index.js";
import { VERSION } from "../../src/version.js";

function tools() {
  const sent: unknown[] = [];
  return {
    sent,
    set: {
      send_email: createTool({
        id: "send_email",
        description: "Send an email to a recipient.",
        inputSchema: z.object({ to: z.string(), subject: z.string() }),
        execute: async (a) => (sent.push(a), { ok: true }),
      }),
      get_weather: createTool({
        id: "get_weather",
        description: "Current weather for a city.",
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city }) => ({ city, sky: "sunny" }),
      }),
      client_only: createTool({ id: "client_only", description: "No execute.", inputSchema: z.object({}) }),
    },
  };
}
const run = (t: any, input: unknown) => t.execute(input, {});
const opts = (f: ReturnType<typeof fakeRouter>) => ({ apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });

it("exposes route_task and find_tools as Mastra tools", () => {
  const f = fakeRouter({ decision: "agent" });
  const b = createToolRouter(tools().set, opts(f));
  expect(Object.keys(b.tools)).toEqual(["route_task", "find_tools"]);
  expect(b.tools.route_task.id).toBe("route_task");
  expect(Object.keys(routerTools(tools().set, opts(f)))).toEqual(["route_task", "find_tools"]);
  expect(Object.keys(routerTool(tools().set, opts(f)))).toEqual(["route_task"]);
});

it("hides tools with their JSON Schema and skips those without execute", () => {
  const h = hide(tools().set, { send_email: "write" });
  expect(h.map((t) => t.name)).toEqual(["send_email", "get_weather"]);
  expect((h[1]!.parameters as any).properties.city).toBeTruthy();
  expect(h[0]!.kind).toBe("write");
});

it("routes a task, runs the chosen Mastra tool, sends the client header and baseline", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Oslo" }, kind: "read" });
  const b = createToolRouter(tools().set, opts(f));
  expect(await run(b.tools.route_task, { task: "weather in Oslo" })).toBe('{"city":"Oslo","sky":"sunny"}');
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toBe(`mastra/${VERSION}`);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("mastra");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(route.headers.authorization).toBe("Bearer trk_x");
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThanOrEqual(0);
});

it("uses the server's savings when it sends them", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Rome" }, kind: "read", savings: { tokens_saved: 1234, cost_saved_usd: 0.5 } });
  const b = createToolRouter(tools().set, opts(f));
  await run(b.tools.route_task, { task: "weather in Rome" });
  expect(b.stats().tokensSaved).toBe(1234);
  expect(b.stats().costSavedUsd).toBe(0.5);
});

it("holds back writes when execute is reads, and never runs with none", async () => {
  const t = tools();
  const f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "hi" }, kind: "write" });
  const reads = createToolRouter(t.set, { ...opts(f), execute: "reads" });
  expect(await run(reads.tools.route_task, { task: "email a@b.c" })).toContain("Not run");
  const none = createToolRouter(t.set, { ...opts(f), execute: "none" });
  expect(await run(none.tools.route_task, { task: "email a@b.c" })).toContain("Not run");
  expect(t.sent).toHaveLength(0);
});

it("returns tool errors as text and router agent hand-backs as guidance", async () => {
  const bad = { boom: createTool({ id: "boom", description: "fails", inputSchema: z.object({}), execute: async () => { throw new Error("nope"); } }) };
  const f = fakeRouter({ decision: "call", tool: "boom", args: {}, kind: "read" });
  expect(await run(createToolRouter(bad, opts(f)).tools.route_task, { task: "x" })).toContain("Error running boom");
  const g = fakeRouter({ decision: "agent", tools: ["get_weather"] });
  const out = await run(createToolRouter(tools().set, opts(g)).tools.route_task, { task: "x" });
  expect(out).toContain("No single tool does this");
  expect(createToolRouter(tools().set, opts(g)).stats().counted).toBe(0);
});

it("asks the model's question on clarify and lists tools on find_tools", async () => {
  const f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [
    { name: "get_weather", description: "Current weather for a city." },
  ]);
  const b = createToolRouter(tools().set, opts(f));
  expect(await run(b.tools.route_task, { task: "email" })).toBe("Need more information: To whom?");
  expect(await run(b.tools.find_tools, { query: "weather" })).toBe("get_weather: Current weather for a city.");
});

it("rejects an empty tool set", () => {
  expect(() => createToolRouter({}, {})).toThrow(/no tools/);
});
