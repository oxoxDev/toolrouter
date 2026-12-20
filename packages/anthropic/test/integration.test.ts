/** The real @anthropic-ai/sdk client and its own toolRunner, against a fake Messages API and a fake router. */
import Anthropic from "@anthropic-ai/sdk";
import { expect, it } from "vitest";
import { fakeRouter, mockCatalog } from "@tinyhumansai/toolrouter-testkit";
import { createToolRouter, runAgent, type AnthropicToolDef } from "../src/index.js";

/** Fake Messages API: scripted replies, records every request body. */
function fakeAnthropic(script: Array<(req: any) => any>) {
  const requests: any[] = [];
  const fn = (async (_url: any, init: RequestInit = {}) => {
    const body = JSON.parse(String(init.body));
    requests.push(body);
    const make = script[Math.min(requests.length - 1, script.length - 1)]!;
    return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: body.model, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 }, ...make(body) }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: fn, requests };
}
const toolUse = { stop_reason: "tool_use", content: [{ type: "tool_use", id: "tu_1", name: "route_task", input: { task: "weather in Paris" } }] };
const final = { stop_reason: "end_turn", content: [{ type: "text", text: "It is 18C and sunny in Paris." }] };

function setup() {
  const cat = mockCatalog();
  const tools: AnthropicToolDef[] = cat.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters, run: async (a) => JSON.stringify(await t.run(a)) }));
  const router = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Paris" }, kind: "read" });
  const bundle = createToolRouter(tools, { apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: router.fetch });
  return { cat, bundle, router };
}

it("toolRunner: the model sees only route_task/find_tools; the real tool runs and its result goes back", async () => {
  const { cat, bundle } = setup();
  const api = fakeAnthropic([() => toolUse, () => final]);
  const client = new Anthropic({ apiKey: "k", baseURL: "http://m.test", fetch: api.fetch, maxRetries: 0 });
  const runner = client.beta.messages.toolRunner({ model: "claude-haiku-4-5", max_tokens: 256, tools: bundle.tools, messages: [{ role: "user", content: "What's the weather in Paris?" }] });
  const msg = await runner;
  expect((msg.content[0] as any).text).toContain("sunny in Paris");

  expect(api.requests).toHaveLength(2);
  expect(api.requests[0].tools.map((t: any) => t.name)).toEqual(["route_task", "find_tools"]);
  const second = api.requests[1].messages.at(-1);
  expect(second.role).toBe("user");
  expect(JSON.stringify(second.content)).toContain("sunny");
  expect(second.content[0].tool_use_id).toBe("tu_1");
  expect(cat.calls).toEqual([{ tool: "get_weather", args: { city: "Paris" } }]);
  expect(bundle.stats().routes).toBe(1);
  expect(bundle.stats().tokensSaved).toBeGreaterThan(0);
});

it("runAgent: the same loop over messages.create", async () => {
  const { cat, bundle, router } = setup();
  const api = fakeAnthropic([() => toolUse, () => final]);
  const client = new Anthropic({ apiKey: "k", baseURL: "http://m.test", fetch: api.fetch, maxRetries: 0 });
  const out = await runAgent(client, bundle, { model: "claude-haiku-4-5", messages: "What's the weather in Paris?", system: "be brief" });
  expect(out.text).toBe("It is 18C and sunny in Paris.");
  expect(api.requests[0].tools.map((t: any) => t.name)).toEqual(["route_task", "find_tools"]);
  expect(api.requests[0].system).toBe("be brief");
  expect(out.messages).toHaveLength(4);
  expect(cat.calls).toHaveLength(1);
  expect(router.calls.find((c) => c.path.endsWith("/route"))!.body.task).toBe("weather in Paris");
});
