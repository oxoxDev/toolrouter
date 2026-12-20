# @tinyhumansai/toolrouter-google-genai

Keep your Google Gen AI SDK tool definitions out of the model's prompt. The model gets one `route_task` tool
(and `find_tools`); [ToolRouter](https://toolrouter.tinyhumans.ai) picks the right tool for a
task in plain words, fills its arguments, and the adapter runs it with your own code.
Your tools, their code and their credentials stay where they are.

## Install

```sh
pnpm add @tinyhumansai/toolrouter-google-genai @google/genai
export TOOLROUTER_API_KEY=trk_…   # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```ts
import { GoogleGenAI } from "@google/genai";
import { createToolRouter } from "@tinyhumansai/toolrouter-google-genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
// myFunctions: { name, description, parametersJsonSchema, run }
const router = createToolRouter(myFunctions);

const res = await ai.models.generateContent({
  model: "gemini-2.5-flash",
  contents: "email bob@acme.com the deck is ready",
  config: { tools: [router.tool] }, // route_task + find_tools; automatic function calling runs the loop
});
console.log(res.text, router.stats());
```

For a manual loop use `router.tools` (the declarations) with `automaticFunctionCalling: { disable: true }`
and answer `response.functionCalls` with `await router.handleAll(calls)`.

`route_task` answers with the tool's result, or a question to ask the user when an argument is
missing, or a note that no single tool fits (then the model can use `find_tools` or split the task).

## Options

- `execute`: `"all"` (default) runs every routed call; `"reads"` runs reads only and returns writes as
  "not run, ask the user to confirm"; `"none"` never runs anything.
- `kinds`: `{ send_email: "write" }` marks tools the router should treat as writes.
- `findTools`: expose `find_tools` too (default true).
- `k`: shortlist size the router decides over.
- `apiKey`, `baseUrl`, `fetch`, `client`: connection (defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the
  hosted router). The adapter sends `X-ToolRouter-Client: google-genai/<version>`.
- `onRoute(result, totals)`: called after each route.

`bundle.stats()` returns the savings tally for this process.

Live test: the model call in `LIVE=1` runs the real `@google/genai` SDK; without `GEMINI_API_KEY` it points at a
local shim that translates Gemini `generateContent` to OpenRouter chat completions (OpenRouter has no
Gemini-native API), so the Gemini wire format itself is simulated. Set `GEMINI_API_KEY` to run against real Gemini.

## What you save

Every tool definition you route is one the model no longer carries in its prompt, and no longer reads
on each step of a tool turn. The adapter measures the hidden definitions (about 4 characters per
token), sends that as the baseline with each route, and the router reports **tokens saved** and
**cost saved** (est.). Only `call` and `clarify` decisions count; an `agent` hand-back counts zero.
Method and numbers: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

A runnable example is in [`examples/google-genai`](../../examples/google-genai).

## Develop

`pnpm install && pnpm test` (no network: unit tests inject a fake `fetch`, and the integration test drives the real
SDK against a fake model server). `LIVE=1 pnpm test:live` runs a real agent loop (needs `TOOLROUTER_API_KEY` and `OPENROUTER_API_KEY`).
