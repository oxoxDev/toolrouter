// A real generateText / ToolLoopAgent loop on AI SDK's own MockLanguageModel; the router is a fake fetch.
import { generateText, isStepCount, jsonSchema, tool, ToolLoopAgent } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";
import { fakeRouter } from "./fakes.js";

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 5, text: 5, reasoning: 0 },
};
function scriptedModel() {
  return new MockLanguageModelV4({
    doGenerate: [
      {
        content: [{ type: "tool-call", toolCallId: "c1", toolName: "route_task", input: JSON.stringify({ task: "weather in Paris" }) }],
        finishReason: { unified: "tool-calls", raw: "tool_calls" },
        usage,
        warnings: [],
      },
      {
        content: [{ type: "text", text: "It is 18C and sunny in Paris." }],
        finishReason: { unified: "stop", raw: "stop" },
        usage,
        warnings: [],
      },
    ] as any,
  });
}
function aiTools() {
  const cat = mockCatalog();
  const set = Object.fromEntries(
    cat.tools.map((t) => [t.name, tool({ description: t.description, inputSchema: jsonSchema(t.parameters as any), execute: async (a: any) => t.run(a) })]),
  );
  return { cat, set };
}
const routeDecision = { decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" };

it("generateText: the model calls route_task, the real tool runs, its result is fed back", async () => {
  const { cat, set } = aiTools();
  const f = fakeRouter(routeDecision);
  const b = await createToolRouter(set, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
  const model = scriptedModel();
  const r = await generateText({ model, tools: b.tools, prompt: "weather in Paris?", stopWhen: isStepCount(5) });
  expect(r.text).toContain("Paris");
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  // the second model call saw the tool result
  expect(JSON.stringify(model.doGenerateCalls[1]!.prompt)).toContain("sunny");
  // the model only ever saw the router tools
  expect((model.doGenerateCalls[0]!.tools ?? []).map((t: any) => t.name)).toEqual(["route_task", "find_tools"]);
  expect(f.calls.find((c) => c.path.endsWith("/sessions"))!.headers["X-ToolRouter-Client"]).toMatch(/^vercel-ai\//);
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThan(0);
});

it("ToolLoopAgent: same loop through an agent", async () => {
  const { cat, set } = aiTools();
  const f = fakeRouter(routeDecision);
  const b = await createToolRouter(set, { baseUrl: "http://r.test/v1", fetch: f.fetch });
  const agent = new ToolLoopAgent({ model: scriptedModel(), tools: b.tools, stopWhen: isStepCount(5) });
  const r = await agent.generate({ prompt: "weather in Paris?" });
  expect(r.text).toContain("Paris");
  expect(cat.calls).toHaveLength(1);
});
