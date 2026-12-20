# @tinyhumansai/toolrouter-openai-agents

Keep your OpenAI Agents SDK tools out of the model's prompt. The model gets one `route_task` tool
(and `find_tools`); [ToolRouter](https://toolrouter.tinyhumans.ai) picks the right tool for a
task in plain words, fills its arguments, and the adapter runs it with your own code.
Your tools, their code and their credentials stay where they are.

## Install

```sh
pnpm add @tinyhumansai/toolrouter-openai-agents @openai/agents zod
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { Agent, run } from "@openai/agents";
import { routerTools } from "@tinyhumansai/toolrouter-openai-agents";

const agent = new Agent({
  name: "Assistant",
  instructions: "Use route_task for anything the tools can do.",
  tools: routerTools(myTools), // myTools: tool() function tools
});
const result = await run(agent, "email bob@acme.com the deck is ready");
console.log(result.finalOutput);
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
  hosted router). The adapter sends `X-ToolRouter-Client: openai-agents/<version>`.
- `onRoute(result, totals)`: called after each route.

`bundle.stats()` returns the savings tally for this process.

## What you save

Every tool definition you route is one the model no longer carries in its prompt, and no longer reads
on each step of a tool turn. The adapter measures the hidden definitions (about 4 characters per
token), sends that as the baseline with each route, and the router reports **tokens saved** and
**cost saved** (est.). Only `call` and `clarify` decisions count; an `agent` hand-back counts zero.
Method and numbers: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

A runnable example is in [`examples/openai-agents`](../../examples/openai-agents).

## Develop

`pnpm install && pnpm test`: unit tests inject a fake `fetch`; `test/integration.test.ts` runs a real OpenAI Agents SDK
loop on its own fake model against a fake router. `LIVE=1 pnpm test:live` drives a real model (OpenRouter,
`OPENROUTER_API_KEY`) through the hosted router (`TOOLROUTER_API_KEY`).
