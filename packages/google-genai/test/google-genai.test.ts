import { expect, it } from "vitest";
import { fakeRouter, mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter, hide, routerTool, type GenAIFunction } from "../src/index.js";

function fns() {
  const cat = mockCatalog();
  const functions: GenAIFunction[] = cat.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters, run: (a) => t.run(a) }));
  return { cat, functions };
}
const opts = (f: ReturnType<typeof fakeRouter>) => ({ apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });

it("declares route_task and find_tools, not the catalog", async () => {
  const b = createToolRouter(fns().functions, opts(fakeRouter({ decision: "agent" })));
  expect(b.declarations.map((d) => d.name)).toEqual(["route_task", "find_tools"]);
  expect((await b.tool.tool()).functionDeclarations).toHaveLength(2);
  expect((b.declarations[0]!.parametersJsonSchema as any).required).toEqual(["task"]);
  expect(await routerTool(fns().functions, opts(fakeRouter({ decision: "agent" }))).tool()).toBeTruthy();
});

it("handle() runs the routed function, answers with a functionResponse and tallies savings", async () => {
  const { cat, functions } = fns();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const b = createToolRouter(functions, opts(f));
  const [part] = await b.tool.callTool([{ id: "c1", name: "route_task", args: { task: "weather in Paris" } }]);
  expect(part!.functionResponse).toEqual({ id: "c1", name: "route_task", response: { output: '{"city":"Paris","temp_c":18,"sky":"sunny"}' } });
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^google-genai\/\d/);
  expect(create.body.tools).toHaveLength(14);
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("google-genai");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThan(0);
});

it("accepts `parameters` as the schema too", () => {
  expect(hide({ name: "x", parameters: { type: "object" }, run: () => 1 }).parameters).toEqual({ type: "object" });
});

it("holds back writes under execute: reads, asks on clarify, errors on unknown functions", async () => {
  const { cat, functions } = fns();
  const w = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "s", body: "b" }, kind: "write" });
  const b = createToolRouter(functions, { ...opts(w), execute: "reads" });
  const r = await b.handle({ name: "route_task", args: { task: "email" } });
  expect(JSON.stringify(r.functionResponse!.response)).toContain("Not run");
  expect(cat.calls).toHaveLength(0);

  const c = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [{ name: "get_weather", description: "Weather." }]);
  const b2 = createToolRouter(functions, opts(c));
  expect((await b2.handle({ name: "route_task", args: { task: "email" } })).functionResponse!.response).toEqual({ output: "Need more information: To whom?" });
  expect((await b2.handle({ name: "find_tools", args: { query: "w" } })).functionResponse!.response).toEqual({ output: "get_weather: Weather." });
  expect((await b2.handle({ name: "nope", args: {} })).functionResponse!.response).toHaveProperty("error");
});

it("returns router failures as an error response, not a throw", async () => {
  const bad = (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch;
  const b = createToolRouter(fns().functions, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: bad });
  expect((await b.handle({ name: "route_task", args: { task: "x" } })).functionResponse!.response).toHaveProperty("error");
});
