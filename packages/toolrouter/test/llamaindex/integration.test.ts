import { agent } from "@llamaindex/workflow";
import { fakeRouter } from "../kit/index.js";
import { expect, it } from "vitest";
import { createToolRouter } from "../../src/llamaindex/index.js";
import { VERSION } from "../../src/version.js";
import { ScriptedLLM, llamaCatalog } from "./helpers.js";

it("a real LlamaIndex agent() loop calls route_task and the adapter runs the real tool", async () => {
  const cat = llamaCatalog();
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read", savings: { tokens_saved: 900, cost_saved_usd: 0.0027 } });
  const bundle = createToolRouter(cat.tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch, kinds: cat.kinds });
  const llm = new ScriptedLLM((messages, n) =>
    n === 0
      ? { toolCalls: [{ id: "c1", name: "route_task", input: { task: "weather in Paris" } }] }
      : { text: "It is sunny in Paris." },
  );
  const workflow = agent({ llm, tools: bundle.tools, systemPrompt: "Use route_task." });
  const res = await workflow.run("What's the weather in Paris?");
  expect(String(res.data.result)).toContain("sunny in Paris");
  // The model only ever saw the two router tools.
  expect(llm.offered[0]).toEqual(["route_task", "find_tools"]);
  expect(f.calls.some((c) => c.path.endsWith("/route"))).toBe(true);
  // The user's own tool ran with the router's arguments.
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  // And the result went back to the model in the next turn.
  const second = JSON.stringify(llm.seen[1]);
  expect(second).toContain("temp_c");
  expect(bundle.stats()).toMatchObject({ routes: 1, tokensSaved: 900 });
  const session = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(session.body.tools).toHaveLength(14);
  expect(session.headers["X-ToolRouter-Client"]).toBe(`llamaindex/${VERSION}`);
});
