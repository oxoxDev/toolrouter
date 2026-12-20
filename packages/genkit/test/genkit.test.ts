import { genkit, z } from "genkit";
import { expect, it } from "vitest";
import { fakeRouter } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter, hide, routerTool } from "../src/index.js";

function setup() {
  const ai = genkit({});
  const sent: unknown[] = [];
  const send = ai.defineTool(
    { name: "send_email", description: "Send an email to a recipient.", inputSchema: z.object({ to: z.string(), subject: z.string() }) },
    async (a) => (sent.push(a), "sent"),
  );
  const weather = ai.defineTool(
    { name: "get_weather", description: "Current weather for a city.", inputSchema: z.object({ city: z.string() }) },
    async ({ city }) => `sunny in ${city}`,
  );
  return { ai, sent, all: [send, weather] };
}
const opts = { apiKey: "trk_x", baseUrl: "http://r.test/v1" };

it("exposes the JSON schema of a Genkit tool to the router", () => {
  const h = hide(setup().all[1]!);
  expect(h.name).toBe("get_weather");
  expect((h.parameters as any).properties.city).toBeTruthy();
});

it("routes a task, runs the chosen Genkit tool and tallies savings", async () => {
  const { ai, all } = setup();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const b = createToolRouter(ai, all, { ...opts, fetch: f.fetch });
  expect(b.tools.map((t) => t.__action.name)).toEqual(["route_task", "find_tools"]);
  expect(await b.tools[0]!({ task: "weather in Paris" })).toBe("sunny in Paris");
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^genkit\/\d/);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("genkit");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(route.headers.authorization).toBe("Bearer trk_x");
  expect(b.stats().routes).toBe(1);
  expect(b.stats().contextTokens).toBeGreaterThan(0);
});

it("uses the server's savings when it sends them", async () => {
  const { ai, all } = setup();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Rome" }, kind: "read", savings: { tokens_saved: 1234, cost_saved_usd: 0.5 } });
  const b = createToolRouter(ai, all, { ...opts, fetch: f.fetch });
  await b.tools[0]!({ task: "weather in Rome" });
  expect(b.stats().tokensSaved).toBe(1234);
  expect(b.stats().costSavedUsd).toBe(0.5);
});

it("holds back writes when execute is reads", async () => {
  const { ai, all, sent } = setup();
  const f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "hi" }, kind: "write" });
  const b = createToolRouter(ai, all, { ...opts, fetch: f.fetch, execute: "reads" });
  expect(await b.tools[0]!({ task: "email a@b.c" })).toContain("Not run");
  expect(sent).toHaveLength(0);
});

it("asks the model's question on clarify and lists tools on find_tools", async () => {
  const { ai, all } = setup();
  const f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [
    { name: "get_weather", description: "Current weather for a city." },
  ]);
  const b = createToolRouter(ai, all, { ...opts, fetch: f.fetch });
  expect(await b.tools[0]!({ task: "email" })).toBe("Need more information: To whom?");
  expect(await b.tools[1]!({ query: "weather" })).toBe("get_weather: Current weather for a city.");
});

it("routerTool gives only route_task", () => {
  const { ai, all } = setup();
  const t = routerTool(ai, all, { ...opts, fetch: fakeRouter({}).fetch });
  expect(t.__action.name).toBe("route_task");
});
