/** Live end to end (LIVE=1): real Anthropic SDK + real hosted router + a real model through OpenRouter's Messages API. */
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { LIVE, LIVE_SYSTEM, LIVE_TASK, liveRouterOptions, mockCatalog, openrouterKey, reportLive } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter, runAgent } from "../src/index.js";

const MODEL = process.env.LIVE_MODEL || "anthropic/claude-haiku-4.5";

describe.skipIf(!LIVE)("live: anthropic", () => {
  function make() {
    const cat = mockCatalog();
    const bundle = createToolRouter(
      cat.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters, run: async (a: any) => JSON.stringify(await t.run(a)) })),
      { ...liveRouterOptions(), kinds: Object.fromEntries(cat.tools.map((t) => [t.name, t.kind])) },
    );
    const client = new Anthropic({ apiKey: openrouterKey(), baseURL: "https://openrouter.ai/api" });
    return { cat, bundle, client };
  }

  it("toolRunner routes a weather task and saves tokens", { timeout: 90_000 }, async () => {
    const { cat, bundle, client } = make();
    const t0 = Date.now();
    const msg = await client.beta.messages.toolRunner({ model: MODEL, max_tokens: 512, thread: false, system: LIVE_SYSTEM, tools: bundle.tools, messages: [{ role: "user", content: LIVE_TASK }] });
    const answer = msg.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const s = bundle.stats();
    reportLive({ framework: "anthropic (toolRunner)", model: MODEL, answer, toolsRun: cat.calls.map((c) => c.tool), routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0 });
    expect(cat.calls.some((c) => c.tool === "get_weather" && /paris/i.test(String(c.args.city)))).toBe(true);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
    expect(answer).toMatch(/18|sunny|Paris/i);
  });

  it("runAgent routes a weather task", { timeout: 90_000 }, async () => {
    const { cat, bundle, client } = make();
    const t0 = Date.now();
    const out = await runAgent(client, bundle, { model: MODEL, system: LIVE_SYSTEM, messages: LIVE_TASK });
    const s = bundle.stats();
    reportLive({ framework: "anthropic (runAgent)", model: MODEL, answer: out.text, toolsRun: cat.calls.map((c) => c.tool), routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0 });
    expect(cat.calls.some((c) => c.tool === "get_weather")).toBe(true);
    expect(s.tokensSaved).toBeGreaterThan(0);
  });
});
