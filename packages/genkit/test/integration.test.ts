import { genkit, z } from "genkit";
import { expect, it } from "vitest";
import { fakeRouter, mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter } from "../src/index.js";

/** Real Genkit generate loop with a scripted model: route_task, then a final answer from the tool result. */
it("Genkit's tool loop calls route_task; the real hidden tool runs and its result flows back", async () => {
  const ai = genkit({});
  const cat = mockCatalog();
  const tools = cat.tools.map((t) =>
    ai.defineTool(
      { name: t.name, description: t.description, inputJsonSchema: t.parameters as any, outputSchema: z.any() },
      async (args: any) => t.run(args),
    ),
  );
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const bundle = createToolRouter(ai, tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });

  const seen: any[] = [];
  const model = ai.defineModel({ name: "scripted", supports: { tools: true, multiturn: true } }, async (req) => {
    seen.push(req);
    const last = req.messages[req.messages.length - 1]!;
    const resp = last.content.find((p) => p.toolResponse)?.toolResponse;
    if (!resp) {
      return {
        message: { role: "model", content: [{ toolRequest: { name: "route_task", ref: "1", input: { task: "weather in Paris" } } }] },
        finishReason: "stop",
      };
    }
    return { message: { role: "model", content: [{ text: `Result: ${JSON.stringify(resp.output)}` }] }, finishReason: "stop" };
  });

  const out = await ai.generate({ model, prompt: "What's the weather in Paris?", tools: bundle.tools });

  // The model only ever saw the router tools.
  expect(seen[0].tools.map((t: any) => t.name).sort()).toEqual(["find_tools", "route_task"]);
  // The real hidden tool ran with the router's arguments.
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  expect(out.text).toContain("temp_c");
  expect(out.text).toContain("18");
  expect(f.calls.some((c) => c.path.endsWith("/route"))).toBe(true);
  expect(bundle.stats().routes).toBe(1);
  expect(bundle.stats().tokensSaved).toBeGreaterThan(0);
});
