// Live: a real OpenRouter model drives an OpenAI Agents SDK run through the real router. `LIVE=1`.
import { Agent, OpenAIChatCompletionsModel, run, setTracingDisabled, tool } from "@openai/agents";
import OpenAI from "openai";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, mockCatalog, openrouterKey, reportLive,
} from "../kit/index.js";
import { describe, expect, it } from "vitest";
import { createToolRouter } from "../../src/openai-agents/index.js";

describe.skipIf(!LIVE)("live", () => {
  it("routes a real task through the hosted router", { timeout: 120_000 }, async () => {
    setTracingDisabled(true);
    const cat = mockCatalog();
    const hidden = cat.tools.map((t) =>
      tool({ name: t.name, description: t.description, parameters: t.parameters as any, strict: false, execute: async (a: any) => JSON.stringify(await t.run(a)) }),
    );
    const b = createToolRouter(hidden, liveRouterOptions());
    const client = new OpenAI({ apiKey: openrouterKey(), baseURL: OPENROUTER_BASE });
    const agent = new Agent({ name: "assistant", instructions: LIVE_SYSTEM, model: new OpenAIChatCompletionsModel(client as any, LIVE_MODEL), tools: b.tools });
    const t0 = Date.now();
    const r = await run(agent, LIVE_TASK);
    const s = b.stats();
    reportLive({
      framework: "openai-agents", model: LIVE_MODEL, answer: String(r.finalOutput).slice(0, 200), toolsRun: cat.calls.map((c) => c.tool),
      routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
    });
    expect(cat.calls.find((c) => c.tool === "get_weather")?.args.city).toMatch(/paris/i);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
  });
});
