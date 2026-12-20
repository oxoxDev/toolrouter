// Route two LlamaIndex tools with ToolRouter. Needs TOOLROUTER_API_KEY; no LLM key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-llamaindex start
import { FunctionTool } from "llamaindex/tools";
import { z } from "zod";
import { createToolRouter } from "@tinyhumansai/toolrouter-llamaindex";

const tools = [
  FunctionTool.from(({ city }: { city: string }) => `It is 18C and sunny in ${city}.`, {
    name: "get_weather",
    description: "Current weather for a city.",
    parameters: z.object({ city: z.string() }),
  }),
  FunctionTool.from(({ to }: { to: string; subject: string; body: string }) => `Email sent to ${to}.`, {
    name: "send_email",
    description: "Send an email to a recipient with a subject and body.",
    parameters: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
  }),
];

const { tools: routed, stats } = createToolRouter(tools as never, { kinds: { send_email: "write" } });
// Give `routed` to `agent({ llm, tools: routed })`. Here we call route_task the way a model would:
const [route] = routed;
console.log(await route!.call({ task: "what's the weather in Lisbon?" } as never));
console.log(await route!.call({ task: "email bob@acme.com that the deck is ready" } as never));
console.log("savings (est.):", stats());
