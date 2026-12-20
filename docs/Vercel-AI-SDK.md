# Vercel AI SDK

`@tinyhumansai/toolrouter-ai-sdk`: keep your `tool()` definitions out of the model's prompt. The model
gets `route_task` (and `find_tools`); the router picks the right tool, fills its arguments, and the
adapter runs it with your own `execute`. Works with `generateText`, `streamText` and `ToolLoopAgent`.

```sh
pnpm add @tinyhumansai/toolrouter-ai-sdk ai zod
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { generateText, isStepCount } from "ai";
import { createToolRouter } from "@tinyhumansai/toolrouter-ai-sdk";

const { tools, stats } = await createToolRouter(myTools); // myTools: tool() definitions with execute
const { text } = await generateText({
  model: "openai/gpt-5",
  tools, // route_task + find_tools instead of myTools
  stopWhen: isStepCount(5),
  prompt: "what's the weather in Paris?",
});
console.log(stats());
```

Tools without an `execute` stay with the model and are not routed.

## Options

`execute` (`"all"`, `"reads"`, `"none"`), `kinds`, `findTools`, `k`, `apiKey`, `baseUrl`, `fetch`,
`onRoute`. The adapter sends `X-ToolRouter-Client: vercel-ai/0.1.0`.

## What you save

Routed definitions no longer ride in every step of the tool loop. The router reports **tokens saved**
and **cost saved** per route; `stats()` sums them. Method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Tested

Unit tests with an injected `fetch`; integration tests run real `generateText` and `ToolLoopAgent`
loops on `MockLanguageModelV4` from `ai/test`; a live test (`LIVE=1`) ran `openai/gpt-4o-mini` through
the hosted router and the real tool ran.
