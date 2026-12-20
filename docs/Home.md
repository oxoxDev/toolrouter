# ToolRouter docs

ToolRouter cuts the tokens and cost of tool use. Without it, your frontier
model (Claude, GPT, Gemini…) carries every tool definition in its prompt and
reads it on every call of a tool turn. With it, those definitions leave the
prompt: a few small router tools take their place, and the router picks the
one tool call a task needs and fills its arguments.

On our 43-tool benchmark the prompt per frontier call went from **13.6K to
3.7K tokens (−73%, measured)**, and the cost per 1,000 turns from **$25.02 to
$5.16 at Sonnet-class list prices (−79%, modelled)**. Your own figures are on
the dashboard's Analytics page, as estimates; [[Savings]] explains the method.

The saving grows with the catalog, because the routed prompt stays 3.7K
whatever the number of tools: at 320 tools of the same average size it is
**up to 95% fewer tokens per frontier call (modelled)**.

The router routes, it never runs: it answers with a `call` (the tool and its
arguments), a `clarify` (the one question it needs answered first) or an
`agent` hand-off (your agent takes over, with the tools to start from). You
keep the credentials and you run the tool.

## Pages

- [[Getting Started]]: a key, the environment variable, the package.
- [[Claude Code plugin|Claude-Code-Plugin]]: put the gateway in front of your MCP servers.
- [[TypeScript SDK|TypeScript-SDK]]: the client, sessions, `doTask`, the savings tally and CLI.
- [[Integrations]]: LangChain, Vercel AI SDK, OpenAI Agents, OpenClaw, Python and CrewAI.
- [[HTTP API|HTTP-API]]: base URL, keys, sessions, route, `baseline` and `savings`.
- [[Savings]]: how tokens and cost saved are estimated.
- [[Billing]]: prepaid credit, charged at model cost.

## Links

- Source: [github.com/tinyhumansai/toolrouter](https://github.com/tinyhumansai/toolrouter)
- npm: [@tinyhumansai/toolrouter](https://www.npmjs.com/package/@tinyhumansai/toolrouter)
- Dashboard: [toolrouter.tinyhumans.ai/dashboard](https://toolrouter.tinyhumans.ai/dashboard)

These pages live in the repository's
[`docs/`](https://github.com/tinyhumansai/toolrouter/tree/main/docs) folder;
the site renders them as they are on `main`.
