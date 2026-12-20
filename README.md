# toolrouter

**Up to 95% fewer tokens, lower cost.** Your agent's model stops carrying every tool
definition in its prompt: the tool router picks the tool and fills its
arguments, and a few small router tools take the catalog's place.

| | Without the router | With ToolRouter |
|---|---|---|
| Prompt per frontier call | 13.6K tokens | 3.7K tokens (measured on a 43-tool benchmark) |
| Prompt per frontier call, 320 tools | 76.1K tokens | 3.7K tokens: **up to 95% fewer** (modelled, same per-tool size) |
| Cost per 1,000 turns | $25.02 | $5.16 (modelled at Sonnet-class list prices) |

Every route answer says what it saved (`savings`: tokens and estimated
dollars), and your account keeps the running total: see it in
[the dashboard](https://toolrouter.tinyhumans.ai/dashboard), with
`toolrouter savings`, or `/toolrouter:savings` in Claude Code. The figures are
estimates; [how they are computed](https://toolrouter.tinyhumans.ai/docs/Savings).

This repo holds the SDKs and plugins that put the tool router into agents and
frameworks.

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
| [`plugins/claude-code`](plugins/claude-code) | Claude Code plugin: the gateway, a skill, `/toolrouter:setup` and `/toolrouter:savings` |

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

session.client.savings();                     // this process: routes, tokens_saved, cost_saved_usd
await session.client.savingsReport({ days: 30 }); // the account, last 30 days
```

```sh
npx -p @tinyhumansai/toolrouter toolrouter savings --days 30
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
