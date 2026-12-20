# @tinyhumansai/toolrouter-genkit

Keep your Genkit tools out of the model's prompt. The model gets one `route_task` tool (and
`find_tools`); [ToolRouter](https://toolrouter.tinyhumans.ai) picks the right tool for a task in plain
words, fills its arguments, and the adapter runs it with your own code. Your tools, their code and
their credentials stay where they are.

## Install

```sh
pnpm add @tinyhumansai/toolrouter-genkit genkit
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { genkit } from "genkit";
import { routerTools } from "@tinyhumansai/toolrouter-genkit";

const ai = genkit({ plugins: [/* your model plugin */] });
const myTools = [weatherTool, sendEmailTool]; // from ai.defineTool(...)

const { text } = await ai.generate({
  model: "openai/gpt-4o",
  tools: routerTools(ai, myTools), // route_task + find_tools instead of myTools
  prompt: "email bob@acme.com the deck is ready",
});
```

`route_task` answers with the tool's result, a question to ask the user when an argument is missing,
or a note that no single tool fits (then the model can use `find_tools` or split the task).

## Options

- `execute`: `"all"` (default) runs every routed call; `"reads"` runs reads only and returns writes as
  "not run, ask the user to confirm"; `"none"` never runs anything.
- `kinds`: `{ send_email: "write" }` marks tools the router should treat as writes.
- `findTools`: expose `find_tools` too (default true).
- `k`: shortlist size the router decides over.
- `apiKey`, `baseUrl`, `fetch`, `client`: connection (defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the
  hosted router). The adapter sends `X-ToolRouter-Client: genkit/<version>`.
- `onRoute(result, totals)`: called after each route.

`createToolRouter(ai, tools, opts)` returns `{ tools, toolset, stats() }`; `stats()` is the savings tally
for this process. The tools are defined on the `ai` instance you pass (names `route_task`, `find_tools`).

## What you save

Every tool definition you route is one the model no longer carries in its prompt, and no longer reads
on each step of a tool turn. The adapter measures the hidden definitions (about 4 characters per
token), sends that as the baseline with each route, and the router reports **tokens saved** and
**cost saved** (est.). Only `call` and `clarify` decisions count; an `agent` hand-back counts zero.
Method and numbers: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

A runnable example is in [`examples/genkit`](../../examples/genkit).

## Develop

`pnpm install && pnpm test` (no network: unit tests inject a fake `fetch`; the integration test drives
Genkit's real generate loop with a scripted model). `pnpm test:live` runs a real model and the hosted
router (`LIVE=1`, needs `OPENROUTER_API_KEY`, `TOOLROUTER_API_KEY`).
