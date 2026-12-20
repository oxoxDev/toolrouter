# LangChain.js and LangGraph.js

`@tinyhumansai/toolrouter-langchain`: put your LangChain tools behind the router. The model gets
`route_task` (and `find_tools`) instead of the whole catalog; the router picks the tool, fills its
arguments, and the adapter runs it with your own code. Works with `createAgent` (langchain v1),
LangGraph's `createReactAgent`, or any model that binds tools.

```sh
pnpm add @tinyhumansai/toolrouter-langchain @langchain/core zod
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { createToolRouter } from "@tinyhumansai/toolrouter-langchain";
import { createAgent } from "langchain";

const { tools, stats } = createToolRouter(myTools); // myTools: StructuredTool[]
const agent = createAgent({ model: "openai:gpt-5", tools });
await agent.invoke({ messages: [{ role: "user", content: "what's the weather in Paris?" }] });
console.log(stats()); // routes, tokensSaved, costSavedUsd (est.)
```

With LangGraph.js:

```ts
import { createReactAgent } from "@langchain/langgraph/prebuilt";
const agent = createReactAgent({ llm: model, tools });
```

## How it works

1. The adapter registers your tools with the router once (name, description, JSON Schema).
2. The model sees only `route_task({ task, context? })` and `find_tools({ query })`.
3. The router answers `call` (the adapter runs your tool and returns its result), `clarify` (the
   question goes back to the model) or `agent` (no single tool fits).

## Options

`execute` (`"all"`, `"reads"`, `"none"`), `kinds` (`{ send_email: "write" }`), `findTools`, `k`,
`apiKey`, `baseUrl`, `fetch`, `onRoute`. The adapter sends `X-ToolRouter-Client: langchain/0.1.0`.

## What you save

The definitions of the routed tools leave the prompt. The adapter measures them and the router reports
**tokens saved** and **cost saved** per route; `stats()` sums them for the process. Method:
[[Savings]] (https://toolrouter.tinyhumans.ai/docs/Savings).

## Tested

Unit tests with an injected `fetch`; integration tests run real `createAgent` and `createReactAgent`
loops on LangChain's `fakeModel`; a live test (`LIVE=1`) ran `openai/gpt-4o-mini` through the hosted
router: the real tool ran and the route reported tokens saved.
