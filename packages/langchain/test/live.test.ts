// Live: a real OpenRouter model drives a LangGraph agent through the real router. `LIVE=1`.
import { DynamicStructuredTool } from "@langchain/core/tools";
import { ChatOpenAI } from "@langchain/openai";
import { createAgent } from "langchain";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, mockCatalog, openrouterKey, reportLive,
} from "@tinyhumansai/toolrouter-testkit";
import { describe, expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";

describe.skipIf(!LIVE)("live", () => {
  it("routes a real task through the hosted router", { timeout: 120_000 }, async () => {
    const cat = mockCatalog();
    const tools = cat.tools.map(
      (t) =>
        new DynamicStructuredTool({
          name: t.name,
          description: t.description,
          schema: t.parameters as any,
          func: async (a: any) => JSON.stringify(await t.run(a)),
        }),
    );
    const b = createToolRouter(tools, liveRouterOptions());
    const model = new ChatOpenAI({ model: LIVE_MODEL, apiKey: openrouterKey(), configuration: { baseURL: OPENROUTER_BASE }, temperature: 0 });
    const agent = createAgent({ model, tools: b.tools, systemPrompt: LIVE_SYSTEM });
    const t0 = Date.now();
    const out: any = await agent.invoke({ messages: [{ role: "user", content: LIVE_TASK }] });
    const s = b.stats();
    reportLive({
      framework: "langchain", model: LIVE_MODEL, answer: String(out.messages.at(-1).content).slice(0, 200),
      toolsRun: cat.calls.map((c) => c.tool), routes: s.routes, tokensSaved: s.tokensSaved,
      costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
    });
    const w = cat.calls.find((c) => c.tool === "get_weather");
    expect(w?.args.city).toMatch(/paris/i);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
  });
});
