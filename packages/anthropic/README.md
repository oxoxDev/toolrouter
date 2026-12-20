# @tinyhumansai/toolrouter-anthropic

Keep your Anthropic SDK tool definitions out of the model's prompt. The model gets one `route_task` tool
(and `find_tools`); [ToolRouter](https://toolrouter.tinyhumans.ai) picks the right tool for a
task in plain words, fills its arguments, and the adapter runs it with your own code.
Your tools, their code and their credentials stay where they are.

## Install

```sh
pnpm add @tinyhumansai/toolrouter-anthropic @anthropic-ai/sdk
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import Anthropic from "@anthropic-ai/sdk";
import { createToolRouter } from "@tinyhumansai/toolrouter-anthropic";

const client = new Anthropic();
// myTools: { name, description, input_schema, run } (betaTool(...) results work too)
const router = createToolRouter(myTools);

// 1. The SDK tool runner:
const message = await client.beta.messages.toolRunner({
  model: "claude-sonnet-4-5",
  max_tokens: 1024,
  tools: router.tools, // route_task + find_tools instead of myTools
  messages: [{ role: "user", content: "email bob@acme.com the deck is ready" }],
});

// 2. Or your own loop: send router.definitions, answer tool_use blocks with router.handleAll(message.content),
//    or let runAgent(client, router, { model, messages: "..." }) do it.
```

`route_task` answers with the tool's result, or a question to ask the user when an argument is
missing, or a note that no single tool fits (then the model can use `find_tools` or split the task).

## Options

- `execute`: `"all"` (default) runs every routed call; `"reads"` runs reads only and returns writes as
  "not run, ask the user to confirm"; `"none"` never runs anything.
- `kinds`: `{ send_email: "write" }` marks tools the router should treat as writes.
- `findTools`: expose `find_tools` too (default true).
- `k`: shortlist size the router decides over.
- `apiKey`, `baseUrl`, `fetch`, `client`: connection (defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the
  hosted router). The adapter sends `X-ToolRouter-Client: anthropic/<version>`.
- `onRoute(result, totals)`: called after each route.

`bundle.stats()` returns the savings tally for this process.

Notes: `toolRunner` runs over a server-side message thread by default; against a backend that is not
Anthropic itself (OpenRouter, a gateway) pass `thread: false`. `runAgent` uses plain `messages.create` and
works anywhere the Messages API does.

## What you save

Every tool definition you route is one the model no longer carries in its prompt, and no longer reads
on each step of a tool turn. The adapter measures the hidden definitions (about 4 characters per
token), sends that as the baseline with each route, and the router reports **tokens saved** and
**cost saved** (est.). Only `call` and `clarify` decisions count; an `agent` hand-back counts zero.
Method and numbers: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

A runnable example is in [`examples/anthropic`](../../examples/anthropic).

## Develop

`pnpm install && pnpm test` (no network: unit tests inject a fake `fetch`, and the integration test drives the real
SDK against a fake model server). `LIVE=1 pnpm test:live` runs a real agent loop (needs `TOOLROUTER_API_KEY` and `OPENROUTER_API_KEY`).
