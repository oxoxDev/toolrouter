import { genkit, z } from "genkit";
import { openAICompatible } from "@genkit-ai/compat-oai";
import { describe, expect, it } from "vitest";
import {
  LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, mockCatalog, openrouterKey, reportLive,
} from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter } from "../src/index.js";

describe.skipIf(!LIVE)("live: Genkit + OpenRouter + hosted router", () => {
  it("routes a real task through a real Genkit generate loop", async () => {
    const ai = genkit({ plugins: [openAICompatible({ name: "openrouter", apiKey: openrouterKey(), baseURL: OPENROUTER_BASE })] });
    const cat = mockCatalog();
    const tools = cat.tools.map((t) =>
      ai.defineTool(
        { name: t.name, description: t.description, inputJsonSchema: t.parameters as any, outputSchema: z.any() },
        async (args: any) => t.run(args),
      ),
    );
    const routes: string[] = [];
    const bundle = createToolRouter(ai, tools, { ...liveRouterOptions(), onRoute: (r) => routes.push(r.status) });
    const t0 = Date.now();
    const out = await ai.generate({
      model: `openrouter/${LIVE_MODEL}`,
      system: LIVE_SYSTEM,
      prompt: LIVE_TASK,
      tools: bundle.tools,
      maxTurns: 5,
    });
    const s = bundle.stats();
    reportLive({
      framework: "genkit", model: LIVE_MODEL, answer: out.text, toolsRun: cat.calls.map((c) => c.tool),
      routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0,
    });
    const w = cat.calls.find((c) => c.tool === "get_weather");
    expect(w?.args.city).toMatch(/paris/i);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
  }, 90_000);
});
