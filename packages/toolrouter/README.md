# @tinyhumansai/toolrouter

TypeScript SDK for the tool router: send a task and your tools, get back the
one tool call that does it.

- **`ToolRouter`**: typed client for the router's `/v1` API (sessions,
  shortlist, route, route records).
- **`RouterSession`**: one session over a fixed tool set, created on first use,
  recreated when it expires, retried while its index builds.
- **`doTask`**: the direct-call shim. Give your harness one `do_task` tool in
  place of the catalog; reads run through your executor, writes come back for
  confirmation.
- **`toolrouter-mcp`**: an MCP server (gateway) that routes over your other MCP
  servers. Any MCP client sees three tools instead of hundreds.

Node 20+, ESM only.

## Install

```sh
pnpm add @tinyhumansai/toolrouter   # or npm i / yarn add
```

## Client

```ts
import { ToolRouter } from "@tinyhumansai/toolrouter";

const router = new ToolRouter({
  baseUrl: "https://router.example.com", // default: TOOLROUTER_URL or http://localhost:8080
  apiKey: process.env.TOOLROUTER_API_KEY, // sent as a bearer token
});

const { session_id } = await router.createSession({
  tools: [
    {
      name: "gmail_send",
      description: "Send an email",
      kind: "write",
      parameters: { type: "object", properties: { to: { type: "string" }, body: { type: "string" } }, required: ["to"] },
    },
    { name: "gmail_search", description: "Search the inbox", kind: "read" },
  ],
});

const d = await router.route(session_id, { task: "email bob@example.com that the deck is ready", now: new Date().toISOString() });
// d.decision: "call" (d.tool, d.args, d.confidence) | "clarify" (d.question, d.missing) | "agent" (d.tools)
```

Errors are `ToolRouterError` with `status`, `code` (`invalid_request`,
`unauthorized`, `not_found`, `indexing`, `no_tools_in_scope`, `network`,
`timeout`, …), `requestId` and `usage`. Model trouble on the server is not an
error: it comes back as an `agent` decision with `degraded: true`.

## Direct-call shim

```ts
import { RouterSession, ToolRouter, doTask } from "@tinyhumansai/toolrouter";

const session = new RouterSession(new ToolRouter(), tools);
const outcome = await doTask("what's on my calendar tomorrow", {
  session,
  execute: (tool, args) => myToolRunner(tool, args),
  policy: "reads", // "reads" (default) | "all" | "none"
});

switch (outcome.status) {
  case "executed": // outcome.result
  case "failed": // outcome.error
  case "proposed": // a write (or a call it may not run): confirm, then run outcome.tool with outcome.args
  case "clarify": // ask the user outcome.question
  case "agent": // fall back to your agent loop, seeded with outcome.tools
}
```

## MCP gateway

`toolrouter-mcp` is an MCP server over stdio. It connects to the MCP servers in
its config, registers all their tools with the router as `<server>_<tool>`, and
exposes:

| Tool | What it does |
|---|---|
| `route_task` | Route one task. Reads run at once and return their result; writes come back as a proposed call |
| `find_tools` | Ranked tools for a query, with input schemas |
| `call_tool` | Run any catalog tool by name |

```sh
TOOLROUTER_URL=http://localhost:8080 npx -y -p @tinyhumansai/toolrouter toolrouter-mcp
```

### Config

The gateway reads `TOOLROUTER_CONFIG`, else `./.toolrouter.json`, else
`~/.config/toolrouter/config.json`. It uses the `.mcp.json` format plus a few
keys. `${VAR}` and `${VAR:-default}` are filled in from the environment.

```json
{
  "mcpServers": {
    "github": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-github"], "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_PERSONAL_ACCESS_TOKEN}" } },
    "linear": { "url": "https://mcp.linear.app/mcp", "headers": { "Authorization": "Bearer ${LINEAR_API_KEY}" } }
  },
  "tools": [{ "name": "crm_find_contact", "description": "Find a CRM contact by name", "parameters": { "type": "object" } }],
  "execute": "reads",
  "scope": { "deny": ["github_delete_*"] }
}
```

- `mcpServers`: stdio (`command`, `args`, `env`, `cwd`) or Streamable HTTP
  (`url`, `headers`). A server that fails to connect is skipped and reported on
  stderr and in the tool answers.
- `tools`: extra tools to route over that the gateway cannot run. Calls to them
  come back as proposed calls for the host.
- `execute`: `reads` (default), `all` or `none`. `TOOLROUTER_EXECUTE`
  overrides it. Read/write comes from the MCP `readOnlyHint` /
  `destructiveHint` annotations, and otherwise the router infers it from the
  tool name.
- `scope`: limits which tools may be routed (`integrations`, `allow`, `deny`;
  a trailing `*` matches a prefix).

The session is created on the first `route_task` or `find_tools`, not at
start-up, so a router that is down does not stop the MCP client from starting.

### Library use

```ts
import { ToolRouter } from "@tinyhumansai/toolrouter";
import { buildCatalog, createGatewayServer } from "@tinyhumansai/toolrouter/mcp";

const server = createGatewayServer({ catalog: buildCatalog(config), router: new ToolRouter() });
await server.connect(transport);
```

## Limitations

- One task per request: multi-step chains are not routed yet. They come back
  as `agent`.
- Each gateway process creates its own router session. Identical tools are
  cached on the server, so this does not embed them again.
- MCP OAuth sign-in for downstream servers is not supported yet. Use header
  tokens.
