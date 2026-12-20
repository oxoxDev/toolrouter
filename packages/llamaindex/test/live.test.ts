import { OpenAI } from "@llamaindex/openai";
import { agent } from "@llamaindex/workflow";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, openrouterKey, reportLive,
} from "@tinyhumansai/toolrouter-testkit";
import { expect, it } from "vitest";
import { createToolRouter } from "../src/index.js";
import { llamaCatalog } from "./helpers.js";

it.skipIf(!LIVE)("live: a LlamaIndex agent on a real model routes a weather task through the hosted router", { timeout: 120_000 }, async () => {
  const cat = llamaCatalog();
  const bundle = createToolRouter(cat.tools, { ...liveRouterOptions(), kinds: cat.kinds });
  const llm = new OpenAI({ model: LIVE_MODEL, apiKey: openrouterKey(), additionalSessionOptions: { baseURL: OPENROUTER_BASE } });
  const workflow = agent({ llm, tools: bundle.tools, systemPrompt: LIVE_SYSTEM });
  const t0 = Date.now();
  const res = await workflow.run(LIVE_TASK);
  const s = bundle.stats();
  reportLive({
    framework: "llamaindex", model: LIVE_MODEL, answer: String(res.data.result), toolsRun: cat.calls.map((c) => c.tool),
    routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
  });
  expect(cat.calls.find((c) => c.tool === "get_weather")?.args).toMatchObject({ city: "Paris" });
  expect(s.routes).toBeGreaterThanOrEqual(1);
  expect(s.tokensSaved).toBeGreaterThan(0);
});
