# LlamaIndex.TS

`@tinyhumansai/toolrouter-llamaindex`: keep your LlamaIndex.TS tools out of the model's prompt. The agent gets
`route_task` (and `find_tools`); the router picks the right tool, fills its arguments, and the adapter
runs it with your own code.

```sh
pnpm add @tinyhumansai/toolrouter-llamaindex @llamaindex/core @llamaindex/workflow
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { agent } from "@llamaindex/workflow";
import { createToolRouter } from "@tinyhumansai/toolrouter-llamaindex";

const { tools, stats } = createToolRouter(myTools); // myTools: FunctionTool[]
const workflow = agent({ llm, tools }); // route_task + find_tools instead of myTools
const result = await workflow.run("what's the weather in Paris?");
console.log(result.data.result, stats());
```

The adapter returns `FunctionTool`s, so it works with `agent()`, `multiAgent()` and `llm.exec`. A tool's zod or JSON Schema parameters are read from its `metadata`.

## Options

`execute` (`"all"`, `"reads"`, `"none"`), `kinds`, `findTools`, `k`, `apiKey`, `baseUrl`, `fetch`,
`onRoute`. The adapter sends `X-ToolRouter-Client: llamaindex/0.1.0`.

## What you save

Routed definitions no longer ride in every step of the tool loop. The router reports **tokens saved**
and **cost saved** per route; `stats()` sums them. Method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Tested

Unit tests with an injected `fetch`; an integration test runs a real `agent()` workflow from `@llamaindex/workflow` on a minimal `ToolCallLLM`; a live test (`LIVE=1`) ran `openai/gpt-4o-mini` (OpenRouter, via `@llamaindex/openai`) through the hosted router and the real tool ran.
