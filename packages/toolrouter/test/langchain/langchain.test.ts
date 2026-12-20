import { DynamicStructuredTool } from "@langchain/core/tools";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter, routerTool } from "../../src/langchain/index.js";
import { fakeRouter } from "../kit/index.js";

function tools() {
  const sent: unknown[] = [];
  const send = new DynamicStructuredTool({
    name: "send_email",
    description: "Send an email to a recipient with a subject and body.",
    schema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    func: async (a) => (sent.push(a), "sent"),
  });
  const weather = new DynamicStructuredTool({
    name: "get_weather",
    description: "Current weather for a city.",
    schema: z.object({ city: z.string() }),
    func: async ({ city }) => `sunny in ${city}`,
  });
  return { sent, all: [send, weather] };
}

it("routes a task, runs the chosen LangChain tool and tallies savings", async () => {
  const { all } = tools();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const b = createToolRouter(all, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(b.tools.map((t) => t.name)).toEqual(["route_task", "find_tools"]);
  const out = await b.tools[0]!.invoke({ task: "weather in Paris" });
  expect(out).toBe("sunny in Paris");
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^langchain\/\d/);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  expect(create.body.tools[1].parameters.properties.city).toBeTruthy();
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("langchain");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(route.headers.authorization).toBe("Bearer trk_x");
  const s = b.stats();
  expect(s.routes).toBe(1);
  expect(s.contextTokens).toBeGreaterThan(0);
});

it("uses the server's savings when it sends them", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Rome" }, kind: "read", savings: { tokens_saved: 1234, cost_saved_usd: 0.5 } });
  const b = createToolRouter(tools().all, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  await b.tools[0]!.invoke({ task: "weather in Rome" });
  expect(b.stats().tokensSaved).toBe(1234);
  expect(b.stats().costSavedUsd).toBe(0.5);
});

it("counts nothing for an agent decision and tells the model what to do", async () => {
  const f = fakeRouter({ decision: "agent", tools: ["send_email"] });
  const b = createToolRouter(tools().all, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  const out = await b.tools[0]!.invoke({ task: "plan my trip" });
  expect(out).toContain("send_email");
  expect(b.stats().tokensSaved).toBe(0);
});

it("passes a clarifying question back to the model", async () => {
  const f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "Who should get it?" });
  const out = await routerTool(tools().all, { baseUrl: "http://r.test/v1", fetch: f.fetch }).invoke({ task: "email" });
  expect(out).toBe("Need more information: Who should get it?");
});

it("holds writes back when execute is reads", async () => {
  const t = tools();
  const f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "s", body: "b" }, kind: "write" });
  const b = createToolRouter(t.all, { baseUrl: "http://r.test/v1", fetch: f.fetch, execute: "reads" });
  const out = await b.tools[0]!.invoke({ task: "email a@b.c" });
  expect(out).toContain("Not run");
  expect(t.sent).toHaveLength(0);
});

it("find_tools lists the router's shortlist; routerTool is just route_task", async () => {
  const f = fakeRouter({}, [{ name: "get_weather", description: "Current weather for a city." }]);
  const b = createToolRouter(tools().all, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(await b.tools[1]!.invoke({ query: "weather" })).toBe("get_weather: Current weather for a city.");
  expect(routerTool(tools().all, { baseUrl: "http://r.test/v1", fetch: f.fetch }).name).toBe("route_task");
});
