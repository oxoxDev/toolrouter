# toolrouter

SDKs and plugins that put the tool router into agents and frameworks.

The hosted router is at [toolrouter.tinyhumans.ai](https://toolrouter.tinyhumans.ai)
(`https://toolrouter.tinyhumans.ai/api`): sign in at
[the dashboard](https://toolrouter.tinyhumans.ai/dashboard) and create an API
key (`trk_…`). A self-hosted router server works too, and so does
[Portal](https://portal.tinyhumans.ai) (`/api/router`, `ptl_…` keys).

Send the router a task and your tools; it returns the one tool call that does
the task (tool, arguments, confidence), a question when a required value is
missing, or a hand-off to your agent with the tools to start from. You keep the
credentials and you run the tool.

| Path | What |
|---|---|
| [`packages/toolrouter`](packages/toolrouter) | [`@tinyhumansai/toolrouter`](https://www.npmjs.com/package/@tinyhumansai/toolrouter): TypeScript client, the `doTask` direct-call shim, and `toolrouter-mcp`, an MCP gateway that routes over your MCP servers |
| [`plugins/claude-code`](plugins/claude-code) | Claude Code plugin: the gateway, a skill and `/toolrouter:setup` |

## Claude Code

```
/plugin marketplace add tinyhumansai/toolrouter
/plugin install toolrouter@tinyhumans
```

## TypeScript

```sh
pnpm add @tinyhumansai/toolrouter
```

```ts
import { RouterSession, ToolRouter, doTask } from "@tinyhumansai/toolrouter";

// toolrouter.tinyhumans.ai by default: TOOLROUTER_API_KEY=trk_… from https://toolrouter.tinyhumans.ai/dashboard
const session = new RouterSession(new ToolRouter(), tools);
const outcome = await doTask("email bob@acme.com that the deck is ready", { session, execute: runTool });
```

## Develop

```sh
pnpm install
pnpm typecheck && pnpm test
pnpm build
```

Unit tests never touch the network: the router is a fake `fetch` and MCP
servers run in memory.

## Status

Early (0.x). The API follows the router server's `/v1` sessions API (served
at toolrouter.tinyhumans.ai's `/api`) and Portal's `/api/router`, and may
change with them.
