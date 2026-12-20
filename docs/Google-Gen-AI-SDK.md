# Google Gen AI SDK

`@tinyhumansai/toolrouter/google-genai` puts your Google Gen AI SDK tools behind the router. The model sees `route_task` (and `find_tools`) instead of the whole catalog; the router picks the tool and fills its arguments, and your own code runs it. Node 20+, ESM only.

```sh
pnpm add @tinyhumansai/toolrouter @google/genai
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Use

```ts
import { GoogleGenAI } from "@google/genai";
import { createToolRouter } from "@tinyhumansai/toolrouter/google-genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const router = createToolRouter(myFunctions); // { name, description, parametersJsonSchema, run }

const res = await ai.models.generateContent({
  model: "gemini-2.5-flash",
  contents: "email bob@acme.com the deck is ready",
  config: { tools: [router.tool] }, // CallableTool: automatic function calling runs the loop
});
```

For a manual loop, pass `router.tools` with `automaticFunctionCalling: { disable: true }` and answer `response.functionCalls` with `await router.handleAll(calls)`.

## Options

| Option | Meaning |
| --- | --- |
| `execute` | `"all"` (default), `"reads"` (writes come back for you to confirm) or `"none"` |
| `kinds` | `{ tool: "read" \| "write" }` so the router can be stricter on writes |
| `findTools` | also expose `find_tools` (default true) |
| `k` | shortlist size the router decides over |
| `apiKey`, `baseUrl`, `fetch`, `client` | connection; defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the hosted router |
| `onRoute` | called after each route with the outcome and the running savings |

The adapter sends `X-ToolRouter-Client: google-genai/<version>`, so your dashboard breaks savings down per client.

## Savings

The adapter measures the tool definitions it keeps out of the prompt and sends them as the baseline on each route. `stats()` returns `{ routes, counted, contextTokens, tokensSaved, costSavedUsd }` for the process; the dashboard shows the account totals. How the numbers are computed: [Savings](Savings).

## Tested

Unit tests (injected fetch), an offline integration test that drives the real SDK against a fake model server, and a live end-to-end run (`LIVE=1`) against the hosted router with a real model. Source: [packages/toolrouter/src/google-genai](https://github.com/tinyhumansai/toolrouter/tree/main/packages/toolrouter/src/google-genai).
