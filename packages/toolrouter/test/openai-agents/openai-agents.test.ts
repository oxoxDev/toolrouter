import { RunContext, tool } from "@openai/agents";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter } from "../../src/openai-agents/index.js";
import { fakeRouter } from "../kit/index.js";

function tools() {
  const sent: unknown[] = [];
  return {
    sent,
    all: [
      tool({
        name: "send_email",
        description: "Send an email to a recipient.",
        parameters: z.object({ to: z.string(), subject: z.string() }),
        execute: async (a) => (sent.push(a), "sent"),
      }),
      tool({
        name: "get_weather",
        description: "Current weather for a city.",
        parameters: z.object({ city: z.string() }),
        execute: async ({ city }) => `sunny in ${city}`,
      }),
    ],
  };
}
const call = (t: any, input: unknown) => t.invoke(new RunContext(), JSON.stringify(input));

it("routes a task and runs the chosen function tool", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Lima" }, kind: "read" });
  const b = createToolRouter(tools().all, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(b.tools.map((t) => t.name)).toEqual(["route_task", "find_tools"]);
  expect(await call(b.tools[0], { task: "weather in Lima", context: null })).toBe("sunny in Lima");
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toMatch(/^openai-agents\/\d/);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  expect(create.body.tools[1].parameters.properties.city).toBeTruthy();
  expect(b.stats().routes).toBe(1);
});

it("holds back writes when execute is reads, asks on clarify, lists on find_tools", async () => {
  const t = tools();
  let f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "hi" }, kind: "write" });
  let b = createToolRouter(t.all, { baseUrl: "http://r.test/v1", fetch: f.fetch, execute: "reads" });
  expect(await call(b.tools[0], { task: "email", context: null })).toContain("Not run");
  expect(t.sent).toHaveLength(0);
  f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [
    { name: "get_weather", description: "Current weather for a city." },
  ]);
  b = createToolRouter(t.all, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  expect(await call(b.tools[0], { task: "email", context: null })).toBe("Need more information: To whom?");
  expect(await call(b.tools[1], { query: "weather" })).toBe("get_weather: Current weather for a city.");
});
