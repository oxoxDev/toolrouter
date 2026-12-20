import { Agent } from "@mastra/core/agent";
import { fakeRouter } from "../kit/index.js";
import { MockLanguageModelV4 } from "ai/test";
import { expect, it } from "vitest";
import { createToolRouter } from "../../src/mastra/index.js";
import { VERSION } from "../../src/version.js";
import { mastraCatalog } from "./helpers.js";

const usage = { inputTokens: { total: 1, noCache: 1 }, outputTokens: { total: 1, text: 1 } };

/** A model that calls `route_task` first, then answers with the tool result it was given. */
function scriptedModel(task: string, seen: { tools: string[][]; toolOutput: string[] }) {
  let step = 0;
  return new MockLanguageModelV4({
    doGenerate: async (o: any) => {
      seen.tools.push((o.tools ?? []).map((t: any) => t.name));
      if (step++ === 0) {
        return { content: [{ type: "tool-call", toolCallId: "c1", toolName: "route_task", input: JSON.stringify({ task }) }], finishReason: { unified: "tool-calls", raw: "tool-calls" }, usage, warnings: [] };
      }
      const last = o.prompt[o.prompt.length - 1];
      seen.toolOutput.push(JSON.stringify(last));
      return { content: [{ type: "text", text: "It is sunny in Paris." }], finishReason: { unified: "stop", raw: "stop" }, usage, warnings: [] };
    },
  } as never);
}

it("a real Mastra Agent loop calls route_task and the adapter runs the real tool", async () => {
  const cat = mastraCatalog();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read", savings: { tokens_saved: 900, cost_saved_usd: 0.0027 } });
  const bundle = createToolRouter(cat.tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch, kinds: cat.kinds });
  const seen = { tools: [] as string[][], toolOutput: [] as string[] };
  const agent = new Agent({
    id: "assistant",
    name: "assistant",
    instructions: "Use route_task.",
    model: scriptedModel("weather in Paris", seen) as never,
    tools: bundle.tools,
  });
  const res = await agent.generate("What's the weather in Paris?");
  expect(res.text).toBe("It is sunny in Paris.");
  // The model only ever saw the two router tools, never the 14 hidden ones.
  expect(seen.tools[0]).toEqual(["route_task", "find_tools"]);
  // The router was asked, and the user's own tool ran with the router's arguments.
  expect(f.calls.some((c) => c.path.endsWith("/route"))).toBe(true);
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  // The tool's result went back through the agent loop to the model.
  expect(seen.toolOutput[0]).toContain("temp_c");
  expect(bundle.stats()).toMatchObject({ routes: 1, tokensSaved: 900 });
  const session = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(session.body.tools).toHaveLength(14);
  expect(session.headers["X-ToolRouter-Client"]).toBe(`mastra/${VERSION}`);
});
