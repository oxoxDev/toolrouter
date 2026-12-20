import { Agent } from "@mastra/core/agent";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, openrouterKey, reportLive,
} from "@tinyhumansai/toolrouter-testkit";
import { expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";
import { mastraCatalog } from "./helpers.js";

it.skipIf(!LIVE)("live: a Mastra agent on a real model routes a weather task through the hosted router", { timeout: 120_000 }, async () => {
  const cat = mastraCatalog();
  const bundle = createToolRouter(cat.tools, { ...liveRouterOptions(), kinds: cat.kinds });
  const provider = createOpenAICompatible({ name: "openrouter", baseURL: OPENROUTER_BASE, apiKey: openrouterKey() });
  const agent = new Agent({ id: "assistant", name: "assistant", instructions: LIVE_SYSTEM, model: provider(LIVE_MODEL) as never, tools: bundle.tools });
  const t0 = Date.now();
  const res = await agent.generate(LIVE_TASK, { maxSteps: 5 });
  const s = bundle.stats();
  reportLive({
    framework: "mastra", model: LIVE_MODEL, answer: res.text, toolsRun: cat.calls.map((c) => c.tool),
    routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
  });
  expect(cat.calls.find((c) => c.tool === "get_weather")?.args).toMatchObject({ city: "Paris" });
  expect(s.routes).toBeGreaterThanOrEqual(1);
  expect(s.tokensSaved).toBeGreaterThan(0);
});
