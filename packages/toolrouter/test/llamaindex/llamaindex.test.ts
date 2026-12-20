import { FunctionTool } from "@llamaindex/core/tools";
import { fakeRouter } from "../kit/index.js";
import { expect, it } from "vitest";
import { z } from "zod";
import { createToolRouter, hide, routerTool, routerTools } from "../../src/llamaindex/index.js";
import { VERSION } from "../../src/version.js";

function tools() {
  const sent: unknown[] = [];
  const send_email = FunctionTool.from(
    (a: { to: string; subject: string }) => (sent.push(a), { ok: true }),
    { name: "send_email", description: "Send an email to a recipient.", parameters: z.object({ to: z.string(), subject: z.string() }) as never },
  );
  const get_weather = FunctionTool.from(({ city }: { city: string }) => ({ city, sky: "sunny" }), {
    name: "get_weather",
    description: "Current weather for a city.",
    parameters: { type: "object", properties: { city: { type: "string" } }, required: ["city"] } as never,
  });
  return { sent, all: [send_email, get_weather] as any[] };
}
const opts = (f: ReturnType<typeof fakeRouter>) => ({ apiKey: "trk_x", baseUrl: "http://r.test/v1", fetch: f.fetch });

it("exposes route_task and find_tools as LlamaIndex tools", () => {
  const f = fakeRouter({ decision: "agent" });
  const b = createToolRouter(tools().all, opts(f));
  expect(b.tools.map((t) => t.metadata.name)).toEqual(["route_task", "find_tools"]);
  expect(b.tools[0]!.metadata.parameters).toMatchObject({ required: ["task"] });
  expect(routerTools(tools().all, opts(f))).toHaveLength(2);
  expect(routerTool(tools().all, opts(f)).metadata.name).toBe("route_task");
});

it("hides tools with their JSON Schema, from zod or plain JSON Schema", () => {
  const h = tools().all.map((t) => hide(t, { send_email: "write" }));
  expect(h.map((t) => t.name)).toEqual(["send_email", "get_weather"]);
  expect((h[0]!.parameters as any).properties.to).toBeTruthy();
  expect((h[1]!.parameters as any).properties.city).toBeTruthy();
  expect(h[0]!.kind).toBe("write");
});

it("routes a task, runs the chosen LlamaIndex tool, sends the client header and baseline", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Oslo" }, kind: "read" });
  const b = createToolRouter(tools().all, opts(f));
  expect(await b.tools[0]!.call({ task: "weather in Oslo" } as never)).toBe('{"city":"Oslo","sky":"sunny"}');
  const create = f.calls.find((c) => c.path.endsWith("/sessions"))!;
  expect(create.headers["X-ToolRouter-Client"]).toBe(`llamaindex/${VERSION}`);
  expect(create.body.tools.map((t: any) => t.name)).toEqual(["send_email", "get_weather"]);
  const route = f.calls.find((c) => c.path.endsWith("/route"))!;
  expect(route.body.baseline.client).toBe("llamaindex");
  expect(route.body.baseline.context_tokens).toBe(b.toolset.contextTokens);
  expect(route.headers.authorization).toBe("Bearer trk_x");
  expect(b.stats().routes).toBe(1);
});

it("uses the server's savings when it sends them", async () => {
  const f = fakeRouter({ decision: "call", tool: "get_weather", args: { city: "Rome" }, kind: "read", savings: { tokens_saved: 1234, cost_saved_usd: 0.5 } });
  const b = createToolRouter(tools().all, opts(f));
  await b.tools[0]!.call({ task: "weather" } as never);
  expect(b.stats()).toMatchObject({ tokensSaved: 1234, costSavedUsd: 0.5 });
});

it("holds back writes when execute is reads", async () => {
  const t = tools();
  const f = fakeRouter({ decision: "call", tool: "send_email", args: { to: "a@b.c", subject: "hi" }, kind: "write" });
  const b = createToolRouter(t.all, { ...opts(f), execute: "reads" });
  expect(await b.tools[0]!.call({ task: "email a@b.c" } as never)).toContain("Not run");
  expect(t.sent).toHaveLength(0);
});

it("returns tool errors as text and agent hand-backs as guidance", async () => {
  const boom = FunctionTool.from(() => { throw new Error("nope"); }, { name: "boom", description: "fails", parameters: { type: "object", properties: {} } as never });
  const f = fakeRouter({ decision: "call", tool: "boom", args: {}, kind: "read" });
  expect(await createToolRouter([boom as any], opts(f)).tools[0]!.call({ task: "x" } as never)).toContain("Error running boom");
  const g = fakeRouter({ decision: "agent", tools: ["get_weather"] });
  const b = createToolRouter(tools().all, opts(g));
  expect(await b.tools[0]!.call({ task: "x" } as never)).toContain("No single tool does this");
  expect(b.stats().counted).toBe(0);
});

it("asks the model's question on clarify and lists tools on find_tools", async () => {
  const f = fakeRouter({ decision: "clarify", tool: "send_email", missing: ["to"], question: "To whom?" }, [
    { name: "get_weather", description: "Current weather for a city." },
  ]);
  const b = createToolRouter(tools().all, opts(f));
  expect(await b.tools[0]!.call({ task: "email" } as never)).toBe("Need more information: To whom?");
  expect(await b.tools[1]!.call({ query: "weather" } as never)).toBe("get_weather: Current weather for a city.");
});

it("rejects an empty tool set", () => {
  expect(() => createToolRouter([], {})).toThrow(/no tools/);
});
