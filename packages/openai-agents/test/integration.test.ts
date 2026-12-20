// A real @openai/agents `run()` loop with a scripted Model; the router is a fake fetch.
import { Agent, Usage, run, setTracingDisabled, tool, type Model, type ModelRequest } from "@openai/agents";
import { mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";
import { fakeRouter } from "./fakes.js";

setTracingDisabled(true);

/** Scripted model: first turn calls route_task, second answers with the tool result it was shown. */
function scriptedModel() {
  const requests: ModelRequest[] = [];
  const model: Model = {
    async getResponse(req) {
      requests.push(req);
      const n = requests.length;
      if (n === 1)
        return {
          usage: new Usage(),
          output: [{ type: "function_call", callId: "c1", name: "route_task", arguments: JSON.stringify({ task: "weather in Paris", context: null }), status: "completed" }],
        } as any;
      return {
        usage: new Usage(),
        output: [{ type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "It is 18C and sunny in Paris." }] }],
      } as any;
    },
    async *getStreamedResponse() {
      throw new Error("not streamed");
    },
  };
  return { model, requests };
}

it("run(): the agent calls route_task, the real function tool runs, its result is fed back", async () => {
  const cat = mockCatalog();
  const hidden = cat.tools.map((t) =>
    tool({
      name: t.name,
      description: t.description,
      parameters: t.parameters as any,
      strict: false,
      execute: async (a: any) => JSON.stringify(await t.run(a)),
    }),
  );
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const b = createToolRouter(hidden, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
  const { model, requests } = scriptedModel();
  const agent = new Agent({ name: "t", instructions: "x", model, tools: b.tools });
  const r = await run(agent, "weather in Paris?");
  expect(r.finalOutput).toContain("Paris");
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  // the model only ever saw the router tools, and the second request carried the tool output
  expect(requests[0]!.tools.map((t: any) => t.name)).toEqual(["route_task", "find_tools"]);
  expect(JSON.stringify(requests[1]!.input)).toContain("sunny");
  expect(b.stats().routes).toBe(1);
  expect(b.stats().tokensSaved).toBeGreaterThan(0);
});
