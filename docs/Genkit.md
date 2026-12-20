# Genkit

`@tinyhumansai/toolrouter-genkit` puts your [Genkit](https://genkit.dev) (JS) tools behind the router.
The model sees `route_task` and `find_tools` instead of the whole catalog; the router picks the tool and
fills its arguments, and the adapter runs your tool with your own code.

```sh
pnpm add @tinyhumansai/toolrouter-genkit genkit
export TOOLROUTER_API_KEY=trk_…
```

## Use

```ts
import { genkit } from "genkit";
import { createToolRouter } from "@tinyhumansai/toolrouter-genkit";

const ai = genkit({ plugins: [/* model plugin */] });
const { tools, stats } = createToolRouter(ai, [weatherTool, sendEmailTool], {
  kinds: { send_email: "write" },
});

const res = await ai.generate({ model: "openai/gpt-4o", tools, prompt: "Weather in Paris?" });
console.log(res.text, stats());
```

`routerTools(ai, tools)` returns just the tool list; `routerTool(ai, tools)` just `route_task`.

## Options

| Option | Meaning |
| --- | --- |
| `execute` | `"all"` (default), `"reads"` (writes come back for you to confirm), `"none"` |
| `kinds` | mark tools `read` or `write` by name |
| `findTools` | also expose `find_tools` (default true) |
| `k` | shortlist size |
| `apiKey`, `baseUrl`, `fetch` | connection; defaults `TOOLROUTER_API_KEY`, `TOOLROUTER_URL`, the hosted router |
| `onRoute` | callback after each route with the outcome and running totals |

The adapter sends `X-ToolRouter-Client: genkit/0.1.0`, so the dashboard shows Genkit in the per-client
breakdown.

## Savings

The adapter measures the tool definitions it hides and sends that as the baseline with each route.
`stats()` returns tokens and cost saved (est.) for the process. Method: [Savings](Savings).

## Tested

Unit tests with an injected `fetch`; an offline test that runs Genkit's real `generate` tool loop with
a scripted model; and a live run (`pnpm test:live`) with a real model through OpenRouter and the hosted
router.
