// Live: a real OpenRouter model drives generateText through the real router. `LIVE=1`.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { generateText, isStepCount, jsonSchema, tool } from "ai";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, mockCatalog, openrouterKey, reportLive,
} from "@tinyhumansai/toolrouter-testkit";
import { describe, expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";

describe.skipIf(!LIVE)("live", () => {
  it("routes a real task through the hosted router", { timeout: 120_000 }, async () => {
    const cat = mockCatalog();
    const set = Object.fromEntries(
      cat.tools.map((t) => [t.name, tool({ description: t.description, inputSchema: jsonSchema(t.parameters as any), execute: async (a: any) => t.run(a) })]),
    );
    const b = await createToolRouter(set, liveRouterOptions());
    const provider = createOpenAICompatible({ name: "openrouter", baseURL: OPENROUTER_BASE, apiKey: openrouterKey() });
    const t0 = Date.now();
    const r = await generateText({
      model: provider(LIVE_MODEL), system: LIVE_SYSTEM, tools: b.tools, prompt: LIVE_TASK, stopWhen: isStepCount(5),
    });
    const s = b.stats();
    reportLive({
      framework: "ai-sdk", model: LIVE_MODEL, answer: r.text.slice(0, 200), toolsRun: cat.calls.map((c) => c.tool),
      routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
    });
    expect(cat.calls.find((c) => c.tool === "get_weather")?.args.city).toMatch(/paris/i);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
  });
});
