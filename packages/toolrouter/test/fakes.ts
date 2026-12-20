import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

export interface Call {
  method: string;
  path: string;
  /** The query string, e.g. `?days=30` ("" when none). */
  search: string;
  headers: Record<string, string>;
  body?: any;
}

/** A fake `fetch` answering by `METHOD path` from a handler; records every call. */
export function fakeFetch(handler: (c: Call) => { status?: number; body?: unknown } | undefined) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL, init: RequestInit = {}) => {
    const u = new URL(String(url));
    const c: Call = {
      method: init.method ?? "GET",
      path: u.pathname,
      search: u.search,
      headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(c);
    const r = handler(c) ?? { status: 404, body: { error: { code: "not_found", message: "no route" } } };
    const status = r.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(r.body ?? {}), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fetch: fn, calls };
}

/** An in-process MCP server with a read tool and a write tool; records calls. */
export async function demoServer() {
  const calls: Array<{ name: string; args: unknown }> = [];
  const server = new Server({ name: "demo", version: "1.0.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "list_issues",
        description: "List open issues in a repository.",
        inputSchema: { type: "object", properties: { repo: { type: "string" } }, required: ["repo"] },
        annotations: { readOnlyHint: true },
      },
      {
        name: "create issue",
        description: "Create an issue.",
        inputSchema: { type: "object", properties: { repo: { type: "string" }, title: { type: "string" } }, required: ["repo", "title"] },
        annotations: { readOnlyHint: false },
      },
    ],
  }));
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    calls.push({ name: req.params.name, args: req.params.arguments });
    return { content: [{ type: "text", text: `${req.params.name} ok` }] };
  });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(b);
  return { client, calls };
}

/** Connect an MCP client to a server in memory. */
export async function clientFor(server: Server) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(b);
  return client;
}
