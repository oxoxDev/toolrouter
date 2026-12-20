import { expect, it } from "vitest";
import { fakeRouter, mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter, hide, routerTool, type AnthropicToolDef } from "../src/index.js";

function defs() {
  const cat = mockCatalog();
  const tools: AnthropicToolDef[] = cat.tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
    run: async (a) => JSON.stringify(await t.run(a)),
  }));
  return { cat, tools };
}
const opts = (f: ReturnType<typeof fakeRouter>) => ({ apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });

it("exposes route_task and find_tools, not the catalog", () => {
  const f = fakeRouter({ decision: "agent" });
  const b = createToolRouter(defs().tools, opts(f));
  expect(b.tools.map((t) => t.name)).toEqual(["route_task", "find_tools"]);
  expect(b.definitions.map((d) => d.name)).toEqual(["route_task", "find_tools"]);
  expect(b.definitions[0]!.input_schema.required).toEqual(["task"]);
  expect(routerTool(defs().tools, opts(f)).name).toBe("route_task");
});

it("handle() runs the routed tool, returns a tool_result and tallies savings", async () => {
  const { cat, tools } = defs();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const b = createToolRouter(tools, opts(f));
  const r = await b.handle({ id: "tu_1", name: "route_task", input: { task: "weather in Paris" } });
  expect(r).toEqual({ type: "tool_result", tool_use_id: "tu_1", content: '{"city":"Paris","temp_c":18,"sky":"sunny"}' });
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^anthropic\/\d/);
  expect(create.body.tools).toHaveLength(14);
  expect(create.body.tools[0].parameters.properties.city).toBeTruthy();
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("anthropic");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThan(0);
});

it("accepts the inputSchema alias and betaTool-style tools", () => {
  const h = hide({ name: "x", inputSchema: { type: "object", properties: {} }, run: () => "ok" });
  expect(h.parameters).toEqual({ type: "object", properties: {} });
  expect(h.description).toBe("x");
});

it("holds back writes when execute is reads, asks on clarify, errors on unknown tools", async () => {
  const { cat, tools } = defs();
  const w = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "s", body: "b" }, kind: "write" });
  const b = createToolRouter(tools, { ...opts(w), execute: "reads" });
  const r = await b.handle({ id: "1", name: "route_task", input: { task: "email" } });
  expect(r.content).toContain("Not run");
  expect(cat.calls).toHaveLength(0);

  const c = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [{ name: "get_weather", description: "Weather." }]);
  const b2 = createToolRouter(tools, opts(c));
  expect((await b2.handle({ id: "2", name: "route_task", input: { task: "email" } })).content).toBe("Need more information: To whom?");
  expect((await b2.handle({ id: "3", name: "find_tools", input: { query: "weather" } })).content).toBe("get_weather: Weather.");
  const u = await b2.handle({ id: "4", name: "nope", input: {} });
  expect(u.is_error).toBe(true);
});

it("reports a router failure as an error tool_result", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "X" } });
  const bad = (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch;
  const b = createToolRouter(defs().tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: bad });
  const r = await b.handle({ id: "9", name: "route_task", input: { task: "x" } });
  expect(r.is_error).toBe(true);
  void f;
});
