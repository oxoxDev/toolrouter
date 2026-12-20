# Mastra

`@tinyhumansai/toolrouter-mastra`: keep your Mastra tools out of the model's prompt. The agent gets
`route_task` (and `find_tools`); the router picks the right tool, fills its arguments, and the adapter
runs it with your own code.

```sh
pnpm add @tinyhumansai/toolrouter-mastra @mastra/core zod
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { Agent } from "@mastra/core/agent";
import { createToolRouter } from "@tinyhumansai/toolrouter-mastra";

const { tools, stats } = createToolRouter(myTools); // myTools: createTool() values, as in Agent({ tools })
const agent = new Agent({
  id: "assistant",
  name: "assistant",
  instructions: "Use route_task for anything with the user's tools.",
  model: "openai/gpt-5",
  tools, // route_task + find_tools instead of myTools
});
const { text } = await agent.generate("what's the weather in Paris?");
console.log(stats());
```

Tools without an `execute` stay with the model and are not routed.

## Options

`execute` (`"all"`, `"reads"`, `"none"`), `kinds`, `findTools`, `k`, `apiKey`, `baseUrl`, `fetch`,
`onRoute`. The adapter sends `X-ToolRouter-Client: mastra/0.1.0`.

## What you save

Routed definitions no longer ride in every step of the tool loop. The router reports **tokens saved**
and **cost saved** per route; `stats()` sums them. Method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Tested

Unit tests with an injected `fetch`; an integration test runs a real Mastra `Agent` loop on `MockLanguageModelV4` from `ai/test`; a live test (`LIVE=1`) ran `openai/gpt-4o-mini` (OpenRouter, via `@ai-sdk/openai-compatible`) through the hosted router and the real tool ran.
