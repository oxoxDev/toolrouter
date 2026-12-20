// Real LangChain / LangGraph agents with LangChain's own fake model; the router is a fake fetch.
import { AIMessage } from "@langchain/core/messages";
import { fakeModel } from "@langchain/core/testing";
import { DynamicStructuredTool } from "@langchain/core/tools";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { createAgent } from "langchain";
import { mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter } from "../src/index.js";
import { fakeRouter } from "./fakes.js";

function lcTools() {
  const cat = mockCatalog();
  const tools = cat.tools.map(
    (t) =>
      new DynamicStructuredTool({
        name: t.name,
        description: t.description,
        schema: z.object({ city: z.string().optional() }).passthrough() as any,
        func: async (a: any) => JSON.stringify(await t.run(a)),
      }),
  );
  return { cat, tools };
}
const routeDecision = { decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" };

function scripted() {
  return fakeModel()
    .respondWithTools([{ name: "route_task", args: { task: "weather in Paris" } }])
    .respond(new AIMessage("It is 18C and sunny in Paris."));
}

for (const [label, build] of [
  ["langchain createAgent", (model: any, tools: any) => createAgent({ model, tools })],
  ["langgraph createReactAgent", (model: any, tools: any) => createReactAgent({ llm: model, tools })],
] as const) {
  it(`${label}: the model calls route_task, the real tool runs, the result goes back`, async () => {
    const { cat, tools } = lcTools();
    const f = fakeRouter(routeDecision);
    const b = createToolRouter(tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });
    const agent = build(scripted(), b.tools);
    const out: any = await agent.invoke({ messages: [{ role: "user", content: "weather in Paris?" }] });
    expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
    const toolMsg = out.messages.find((m: any) => m.type === "tool" || m._getType?.() === "tool");
    expect(String(toolMsg.content)).toContain('"sky":"sunny"');
    expect(toolMsg.name).toBe("route_task");
    expect(String(out.messages.at(-1).content)).toContain("Paris");
    expect(f.calls.find((c) => c.path.endsWith("/route"))!.body.baseline.client).toBe("langchain");
    expect(b.stats().routes).toBe(1);
    expect(b.stats().tokensSaved).toBeGreaterThan(0);
  });
}
