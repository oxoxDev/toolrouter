# toolrouter

SDKs and plugins that put the tool router into agents and frameworks.

The hosted router is [Portal](https://portal.tinyhumans.ai) (`/api/router`,
API keys `ptl_…`, billed per call); a self-hosted router server works too.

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
/plugin install toolrouter@toolrouter
```

## TypeScript

```sh
pnpm add @tinyhumansai/toolrouter
```

```ts
import { RouterSession, ToolRouter, doTask } from "@tinyhumansai/toolrouter";

// Portal by default: TOOLROUTER_API_KEY=ptl_… from https://portal.tinyhumans.ai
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

Early (0.x). The API follows Portal's `/api/router` and the router server's
`/v1` sessions API, and may change with them.
