import { describe, expect, it } from "vitest";
import { DEFAULT_BASE_URL, RouterSession, ToolRouter, resolveBaseUrl } from "../src/client.js";
import { buildCatalog } from "../src/mcp/catalog.js";
import { rankTools, tokens } from "../src/mcp/rank.js";
import { createGatewayServer } from "../src/mcp/server.js";
import { clientFor, demoServer, fakeFetch } from "./fakes.js";

describe("resolveBaseUrl", () => {
  it("keeps a path, and gives a bare origin the hosted router's, Portal's or the router server's root", () => {
    expect(resolveBaseUrl("https://toolrouter.tinyhumans.ai")).toBe("https://toolrouter.tinyhumans.ai/api");
    expect(resolveBaseUrl("https://toolrouter.tinyhumans.ai/")).toBe("https://toolrouter.tinyhumans.ai/api");
    expect(resolveBaseUrl("https://toolrouter.tinyhumans.ai/api/")).toBe("https://toolrouter.tinyhumans.ai/api");
    expect(resolveBaseUrl("https://portal.tinyhumans.ai")).toBe("https://portal.tinyhumans.ai/api/router");
    expect(resolveBaseUrl("https://staging.tinyhumans.ai")).toBe("https://staging.tinyhumans.ai/api/router");
    expect(resolveBaseUrl("https://portal.tinyhumans.ai/api/router/")).toBe("https://portal.tinyhumans.ai/api/router");
    expect(resolveBaseUrl("http://localhost:8080")).toBe("http://localhost:8080/v1");
    expect(resolveBaseUrl("http://localhost:8080/v1")).toBe("http://localhost:8080/v1");
    expect(resolveBaseUrl("https://eviltinyhumans.ai")).toBe("https://eviltinyhumans.ai/v1");
  });

  it("defaults to toolrouter.tinyhumans.ai, which has a shortlist; Portal has none", () => {
    const r = new ToolRouter({ baseUrl: undefined });
    expect(DEFAULT_BASE_URL).toBe("https://toolrouter.tinyhumans.ai/api");
    expect(new ToolRouter({ baseUrl: DEFAULT_BASE_URL }).hasShortlist).toBe(true);
    expect(new ToolRouter({ baseUrl: "https://toolrouter.tinyhumans.ai" }).hasShortlist).toBe(true);
    expect(new ToolRouter({ baseUrl: "https://portal.tinyhumans.ai" }).hasShortlist).toBe(false);
    expect(new ToolRouter({ baseUrl: "http://localhost:8080" }).hasShortlist).toBe(true);
    expect(r.baseUrl).toBe(process.env.TOOLROUTER_URL ? resolveBaseUrl(process.env.TOOLROUTER_URL) : DEFAULT_BASE_URL);
  });
});

describe("toolrouter.tinyhumans.ai", () => {
  it("calls /api paths with the trk_ key as a bearer token, and has shortlist and route records", async () => {
    const f = fakeFetch((c) => {
      if (c.path === "/api/sessions") return { status: 201, body: { session_id: "ses_1" } };
      if (c.path === "/api/sessions/ses_1/shortlist") return { status: 200, body: { tools: [] } };
      if (c.path === "/api/routes/rt_1") return { status: 200, body: { route_id: "rt_1" } };
      return undefined;
    });
    const router = new ToolRouter({ baseUrl: "https://toolrouter.tinyhumans.ai", apiKey: "trk_test", fetch: f.fetch });
    await router.createSession({ tools: [] });
    await router.shortlist("ses_1", { task: "x" });
    await router.getRoute("rt_1");
    expect(f.calls.map((c) => c.path)).toEqual(["/api/sessions", "/api/sessions/ses_1/shortlist", "/api/routes/rt_1"]);
    expect(f.calls[0]!.headers.authorization).toBe("Bearer trk_test");
  });
});

describe("Portal", () => {
  it("calls /api/router paths", async () => {
    const f = fakeFetch((c) => (c.path === "/api/router/sessions" ? { status: 201, body: { session_id: "ses_1" } } : undefined));
    await new ToolRouter({ baseUrl: "https://portal.tinyhumans.ai", fetch: f.fetch }).createSession({ tools: [] });
    expect(f.calls[0]!.path).toBe("/api/router/sessions");
  });

  it("retries a busy 429 after Retry-After", async () => {
    let n = 0;
    const calls: string[] = [];
    const fetchImpl = (async (url: string) => {
      const path = new URL(url).pathname;
      calls.push(path);
      if (path.endsWith("/sessions")) return new Response(JSON.stringify({ session_id: "ses_1" }), { status: 201 });
      if (++n === 1)
        return new Response(JSON.stringify({ error: { code: "busy", message: "retry" } }), { status: 429, headers: { "retry-after": "0" } });
      return new Response(JSON.stringify({ decision: "agent", confidence: 0, backend: "x", route_id: "rt" }), { status: 200 });
    }) as typeof fetch;
    const s = new RouterSession(new ToolRouter({ baseUrl: "https://portal.tinyhumans.ai", fetch: fetchImpl }), [{ name: "t", description: "d" }]);
    await expect(s.route({ task: "x" })).resolves.toMatchObject({ decision: "agent" });
    expect(calls.filter((p) => p.endsWith("/route"))).toHaveLength(2);
  });

  it("gateway: find_tools ranks locally without a session, and explains a low balance", async () => {
    const demo = await demoServer();
    const catalog = await buildCatalog({ mcpServers: { gh: { command: "x" } } }, async () => demo.client);
    const f = fakeFetch((c) =>
      c.path === "/api/router/sessions" ? { status: 402, body: { error: { code: "insufficient_balance", message: "low" } } } : undefined,
    );
    const router = new ToolRouter({ baseUrl: "https://portal.tinyhumans.ai", fetch: f.fetch });
    const client = await clientFor(createGatewayServer({ catalog, router }));
    const found = (await client.callTool({ name: "find_tools", arguments: { query: "create an issue" } })) as any;
    expect(JSON.parse(found.content[0].text).tools[0]).toMatchObject({ name: "gh_create_issue", runnable: true });
    expect(f.calls).toHaveLength(0);
    const routed = (await client.callTool({ name: "route_task", arguments: { task: "open an issue" } })) as any;
    expect(routed.isError).toBe(true);
    expect(routed.content[0].text).toContain("top it up in Portal");
  });
});

describe("rankTools", () => {
  const tools = [
    { name: "gmail_send_email", description: "Send an email to one recipient" },
    { name: "calendar_create_event", description: "Create a calendar event" },
    { name: "github_listIssues", description: "List open issues in a repository" },
  ];
  it("splits names and ranks by shared words", () => {
    expect(tokens("github_listIssues")).toEqual(["github", "list", "issues"]);
    expect(rankTools(tools, "email bob", 2).map((r) => r.tool.name)).toEqual(["gmail_send_email"]);
    expect(rankTools(tools, "list the issues", 3)[0]!.tool.name).toBe("github_listIssues");
    expect(rankTools(tools, "zzz", 3)).toEqual([]);
  });
});

describe("retryAfter", () => {
  it("is undefined when the answer has no Retry-After header", async () => {
    const f = fakeFetch(() => ({ status: 402, body: { error: { code: "insufficient_balance", message: "low" } } }));
    const err = await new ToolRouter({ baseUrl: "https://portal.tinyhumans.ai", fetch: f.fetch }).createSession({ tools: [] }).catch((e) => e);
    expect(err.code).toBe("insufficient_balance");
    expect(err.retryAfter).toBeUndefined();
  });
});
