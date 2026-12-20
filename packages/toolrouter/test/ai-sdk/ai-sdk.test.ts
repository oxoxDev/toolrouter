import { tool } from "ai";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter } from "../../src/ai-sdk/index.js";
import { fakeRouter } from "../kit/index.js";

function tools() {
  const sent: unknown[] = [];
  return {
    sent,
    set: {
      send_email: tool({
        description: "Send an email to a recipient.",
        inputSchema: z.object({ to: z.string(), subject: z.string() }),
        execute: async (a) => (sent.push(a), { ok: true }),
      }),
      get_weather: tool({
        description: "Current weather for a city.",
        inputSchema: z.object({ city: z.string() }),
        execute: async ({ city }) => ({ city, sky: "sunny" }),
      }),
      client_only: tool({ description: "No execute: stays with the model.", inputSchema: z.object({}) }),
    },
  };
}
const run = (t: any, input: unknown) => t.execute(input, { toolCallId: "1", messages: [] });

it("routes a task and runs the chosen AI SDK tool", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Oslo" }, kind: "read" });
  const b = await createToolRouter(tools().set, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(Object.keys(b.tools)).toEqual(["route_task", "find_tools"]);
  expect(await run(b.tools.route_task, { task: "weather in Oslo" })).toBe('{"city":"Oslo","sky":"sunny"}');
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^vercel-ai\/\d/);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  expect(create.body.tools[1].parameters.properties.city).toBeTruthy();
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThanOrEqual(0);
});

it("holds back writes when execute is reads", async () => {
  const t = tools();
  const f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "hi" }, kind: "write" });
  const b = await createToolRouter(t.set, { baseUrl: "http://r.test/v1", fetch: f.fetch, execute: "reads" });
  expect(await run(b.tools.route_task, { task: "email a@b.c" })).toContain("Not run");
  expect(t.sent).toHaveLength(0);
});

it("asks the model's question on clarify and lists tools on find_tools", async () => {
  const f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [
    { name: "get_weather", description: "Current weather for a city." },
  ]);
  const b = await createToolRouter(tools().set, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(await run(b.tools.route_task, { task: "email" })).toBe("Need more information: To whom?");
  expect(await run(b.tools.find_tools, { query: "weather" })).toBe("get_weather: Current weather for a city.");
});
