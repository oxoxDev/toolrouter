# OpenAI Agents SDK (JS)

`@tinyhumansai/toolrouter-openai-agents`: keep your function tools out of the agent's prompt. The agent
gets `route_task` (and `find_tools`); the router picks the right tool, fills its arguments, and the
adapter runs it with your own code. Only function tools are routed; hosted tools (web search, MCP)
stay as they are.

```sh
pnpm add @tinyhumansai/toolrouter-openai-agents @openai/agents zod
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { Agent, run } from "@openai/agents";
import { createToolRouter } from "@tinyhumansai/toolrouter-openai-agents";

const { tools, stats } = createToolRouter(myTools); // myTools: tool() function tools
const agent = new Agent({ name: "Assistant", instructions: "Use route_task for anything the tools can do.", tools });
const result = await run(agent, "what's the weather in Paris?");
console.log(result.finalOutput, stats());
```

## Options

`execute` (`"all"`, `"reads"`, `"none"`), `kinds`, `findTools`, `k`, `apiKey`, `baseUrl`, `fetch`,
`onRoute`. The adapter sends `X-ToolRouter-Client: openai-agents/0.1.0`.

## What you save

The routed tool definitions leave the agent's prompt. The router reports **tokens saved** and **cost
saved** per route; `stats()` sums them. Method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Tested

Unit tests with an injected `fetch`; an integration test runs a real `run()` loop on a scripted `Model`;
a live test (`LIVE=1`) ran `openai/gpt-4o-mini` through OpenRouter and the hosted router and the real
tool ran.
