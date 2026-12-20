/** The real @google/genai client and its own automatic function calling, against a fake generateContent API and a fake router. */
import { GoogleGenAI } from "@google/genai";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeRouter, mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter } from "../src/index.js";

const reply = (parts: unknown[]) => ({ candidates: [{ content: { role: "model", parts }, finishReason: "STOP", index: 0 }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } });
const requests: any[] = [];
let script: unknown[] = [];

beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal("fetch", (async (url: any, init: RequestInit = {}) => {
    if (!String(url).startsWith("http://gemini.test")) throw new Error(`unexpected fetch ${url}`);
    requests.push(JSON.parse(String(init.body)));
    const body = script[Math.min(requests.length - 1, script.length - 1)];
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch);
});
afterEach(() => vi.unstubAllGlobals());

function setup() {
  const cat = mockCatalog();
  const router = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const bundle = createToolRouter(cat.tools.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.parameters, run: (a: any) => t.run(a) })), { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: router.fetch });
  const ai = new GoogleGenAI({ apiKey: "k", httpOptions: { baseUrl: "http://gemini.test" } });
  return { cat, router, bundle, ai };
}

it("automatic function calling: the model sees only route_task/find_tools; the real function runs and its result goes back", async () => {
  script = [reply([{ functionCall: { name: "route_task", args: { task: "weather in Paris" } } }]), reply([{ text: "It is 18C and sunny in Paris." }])];
  const { cat, bundle, ai } = setup();
  const res = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: "What's the weather in Paris?", config: { tools: [bundle.tool] } });
  expect(res.text).toBe("It is 18C and sunny in Paris.");
  expect(requests).toHaveLength(2);
  expect(requests[0].tools[0].functionDeclarations.map((d: any) => d.name)).toEqual(["route_task", "find_tools"]);
  const fr = requests[1].contents.at(-1).parts[0].functionResponse;
  expect(fr.name).toBe("route_task");
  expect(JSON.stringify(fr.response)).toContain("sunny");
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  expect(bundle.stats().routes).toBe(1);
  expect(bundle.stats().tokensSaved).toBeGreaterThan(0);
});

it("manual loop with bundle.tools and bundle.handleAll", async () => {
  script = [reply([{ functionCall: { name: "route_task", args: { task: "weather in Paris" } } }]), reply([{ text: "Sunny." }])];
  const { cat, bundle, ai } = setup();
  const config = { tools: bundle.tools, automaticFunctionCalling: { disable: true } };
  const first = await ai.models.generateContent({ model: "gemini-2.5-flash", contents: "weather?", config });
  const parts = await bundle.handleAll(first.functionCalls!);
  const second = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [{ role: "user", parts: [{ text: "weather?" }] }, first.candidates![0]!.content!, { role: "user", parts }],
    config,
  });
  expect(second.text).toBe("Sunny.");
  expect(cat.calls).toHaveLength(1);
  expect(requests[0].tools[0].functionDeclarations).toHaveLength(2);
});
