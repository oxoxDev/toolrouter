# Anthropic SDK

`@tinyhumansai/toolrouter/anthropic` puts your Anthropic SDK tools behind the router. The model sees `route_task` (and `find_tools`) instead of the whole catalog; the router picks the tool and fills its arguments, and your own code runs it. Node 20+, ESM only.

```sh
pnpm add @tinyhumansai/toolrouter @anthropic-ai/sdk
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Use

```ts
import Anthropic from "@anthropic-ai/sdk";
import { createToolRouter } from "@tinyhumansai/toolrouter/anthropic";

const client = new Anthropic();
const router = createToolRouter(myTools); // { name, description, input_schema, run }

const message = await client.beta.messages.toolRunner({
  model: "claude-sonnet-4-5",
  max_tokens: 1024,
  tools: router.tools,
  messages: [{ role: "user", content: "email bob@acme.com the deck is ready" }],
});
```

Without the tool runner, send `router.definitions` to `client.messages.create`, answer the `tool_use` blocks with `await router.handleAll(message.content)` (a `tool_result` block each), or call `runAgent(client, router, { model, messages })` for a small loop. `toolRunner` runs over a server-side thread by default; pass `thread: false` on a gateway such as OpenRouter.

## Options

| Option | Meaning |
| --- | --- |
| `execute` | `"all"` (default), `"reads"` (writes come back for you to confirm) or `"none"` |
| `kinds` | `{ tool: "read" \| "write" }` so the router can be stricter on writes |
| `findTools` | also expose `find_tools` (default true) |
| `k` | shortlist size the router decides over |
| `apiKey`, `baseUrl`, `fetch`, `client` | connection; defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the hosted router |
| `onRoute` | called after each route with the outcome and the running savings |

The adapter sends `X-ToolRouter-Client: anthropic/<version>`, so your dashboard breaks savings down per client.

## Savings

The adapter measures the tool definitions it keeps out of the prompt and sends them as the baseline on each route. `stats()` returns `{ routes, counted, contextTokens, tokensSaved, costSavedUsd }` for the process; the dashboard shows the account totals. How the numbers are computed: [Savings](Savings).

## Tested

Unit tests (injected fetch), an offline integration test that drives the real SDK against a fake model server, and a live end-to-end run (`LIVE=1`) against the hosted router with a real model. Source: [packages/toolrouter/src/anthropic](https://github.com/tinyhumansai/toolrouter/tree/main/packages/toolrouter/src/anthropic).
