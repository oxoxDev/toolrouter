/**
 * Live end to end (LIVE=1): real @google/genai SDK + real hosted router. With GEMINI_API_KEY the SDK talks to
 * real Gemini (gemini-2.5-flash). Without it (OpenRouter has no Gemini-native API) the SDK talks to a local
 * shim that translates generateContent to OpenRouter chat completions, so the SDK, adapter and router are
 * real and only the Gemini wire format is simulated.
 */
import { createServer, type Server } from "node:http";
import { GoogleGenAI } from "@google/genai";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LIVE, LIVE_MODEL, LIVE_SYSTEM, LIVE_TASK, OPENROUTER_BASE, liveRouterOptions, mockCatalog, openrouterKey, reportLive } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter } from "../src/index.js";

const REAL_GEMINI = !!process.env.GEMINI_API_KEY;
const MODEL = REAL_GEMINI ? "gemini-2.5-flash" : LIVE_MODEL;

/** Gemini generateContent request -> OpenRouter chat completion -> Gemini response. */
async function translate(req: any): Promise<unknown> {
  const messages: any[] = [];
  const sys = req.systemInstruction?.parts?.map((p: any) => p.text).join("");
  if (sys) messages.push({ role: "system", content: sys });
  let n = 0;
  const pending: string[] = [];
  for (const c of req.contents ?? []) {
    const calls = (c.parts ?? []).filter((p: any) => p.functionCall);
    const resps = (c.parts ?? []).filter((p: any) => p.functionResponse);
    const text = (c.parts ?? []).filter((p: any) => p.text).map((p: any) => p.text).join("");
    if (c.role === "model") {
      const tool_calls = calls.map((p: any) => {
        const id = `call_${n++}`;
        pending.push(id);
        return { id, type: "function", function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args ?? {}) } };
      });
      messages.push({ role: "assistant", content: text || null, ...(tool_calls.length ? { tool_calls } : {}) });
    } else if (resps.length) {
      for (const p of resps) messages.push({ role: "tool", tool_call_id: pending.shift() ?? `call_${n}`, content: JSON.stringify(p.functionResponse.response) });
    } else messages.push({ role: "user", content: text });
  }
  if (process.env.SHIM_DEBUG) console.log("SHIMREQ", JSON.stringify(req).slice(0, 1500));
  const tools = (req.tools ?? []).flatMap((t: any) => t.functionDeclarations ?? []).map((d: any) => ({
    type: "function",
    function: { name: d.name, description: d.description, parameters: d.parametersJsonSchema ?? d.parameters ?? { type: "object", properties: {} } },
  }));
  const r = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${openrouterKey()}` },
    body: JSON.stringify({ model: MODEL, messages, ...(tools.length ? { tools } : {}), max_tokens: 512 }),
  });
  const j: any = await r.json();
  const m = j.choices?.[0]?.message;
  if (!m) throw new Error(`openrouter: ${JSON.stringify(j).slice(0, 300)}`);
  const parts: any[] = [];
  if (m.content) parts.push({ text: m.content });
  for (const tc of m.tool_calls ?? []) parts.push({ functionCall: { name: tc.function.name, args: JSON.parse(tc.function.arguments || "{}") } });
  return { candidates: [{ content: { role: "model", parts }, finishReason: "STOP", index: 0 }] };
}

describe.skipIf(!LIVE)("live: google-genai", () => {
  let server: Server | undefined;
  let baseUrl: string | undefined;
  beforeAll(async () => {
    if (REAL_GEMINI) return;
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", async () => {
        try {
          const out = await translate(JSON.parse(body));
          res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
        } catch (e) {
          res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: String(e) } }));
        }
      });
    });
    await new Promise<void>((ok) => server!.listen(0, "127.0.0.1", ok));
    baseUrl = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(() => void server?.close());

  it("automatic function calling routes a weather task and saves tokens", { timeout: 90_000 }, async () => {
    const cat = mockCatalog();
    const bundle = createToolRouter(
      cat.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters, run: (a: any) => t.run(a) })),
      { ...liveRouterOptions(), kinds: Object.fromEntries(cat.tools.map((t) => [t.name, t.kind])) },
    );
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "shim", ...(baseUrl ? { httpOptions: { baseUrl } } : {}) });
    const t0 = Date.now();
    const res = await ai.models.generateContent({ model: MODEL, contents: LIVE_TASK, config: { systemInstruction: LIVE_SYSTEM, tools: [bundle.tool] } });
    const s = bundle.stats();
    reportLive({ framework: REAL_GEMINI ? "google-genai (real Gemini)" : "google-genai (OpenRouter shim)", model: MODEL, answer: res.text ?? "", toolsRun: cat.calls.map((c) => c.tool), routes: s.routes, tokensSaved: s.tokensSaved, costSavedUsd: s.costSavedUsd, contextTokens: s.contextTokens, ms: Date.now() - t0 });
    expect(cat.calls.some((c) => c.tool === "get_weather" && /paris/i.test(String(c.args.city)))).toBe(true);
    expect(s.routes).toBeGreaterThanOrEqual(1);
    expect(s.tokensSaved).toBeGreaterThan(0);
    expect(res.text).toMatch(/18|sunny|Paris/i);
  });
});
