# ToolRouter for Zapier

Zapier has no stdio MCP client, so the gateway cannot run inside it. There are two sensible routes.

## A. Route a task in a Zap: Code by Zapier + the HTTP API

Add a **Code by Zapier** (JavaScript) step, paste [`code-by-zapier.js`](https://github.com/tinyhumansai/toolrouter/tree/main/integrations/zapier/code-by-zapier.js) and set the
Input Data: `apiKey` (a `trk_…` key from https://toolrouter.tinyhumans.ai/dashboard), `task`, and `toolsJson` (a JSON array of the
tools your Zap can run: `name`, `description`, `kind`, `parameters` as JSON Schema). The step creates a session, routes the task
(retrying while the router indexes) and outputs `decision` (`call` | `clarify` | `agent`), `tool`, `argsJson`, `question` and
`savings_line`. Follow it with Paths on `decision` and your own action steps. It sends `X-ToolRouter-Client: zapier`. API:
[[HTTP API|HTTP-API]].

## B. Zapier's MCP server as a downstream server of the gateway

Zapier MCP exposes your Zapier actions as an MCP server (a URL you copy from mcp.zapier.com). Put it behind the gateway in
`~/.config/toolrouter/config.json` so an MCP client (Claude Code, Cursor, Codex, …) sees four tools instead of every Zapier
action's definition:

```json
{ "mcpServers": { "zapier": { "url": "https://mcp.zapier.com/api/mcp/s/<your-server-secret>/mcp" } } }
```

(Use the exact URL, and headers if any, that Zapier shows for your server; it carries a secret, so keep the file private.)

## Savings

Route A returns `savings_line`: `ToolRouter saved ~N tokens (P%, ~$X est.)`. Route B: the line ends each `route_task` answer.
Estimates; method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Tested

- A: **run for real** (Node, the file as written, `fetch`) against the live router: created a session with two Gmail tools,
  routed "email bob@acme.com that the deck is ready" and got `call` / `gmail_send` with `to=bob@acme.com` and a savings line
  (`node --test integrations/_test/smoke.test.mjs`). Not run inside Zapier itself (no account used).
- B: the `url` server entry is the gateway's documented format; **not tested** against Zapier MCP (needs a Zapier account and
  its server URL). The URL above is a placeholder shape, not a real endpoint.
