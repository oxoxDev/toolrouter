// Route two OpenAI Agents SDK tools with ToolRouter. Needs TOOLROUTER_API_KEY; no OpenAI key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-openai-agents start
import { RunContext, tool } from "@openai/agents";
import { z } from "zod";
import { createToolRouter } from "@tinyhumansai/toolrouter/openai-agents";

const tools = [
  tool({
    name: "get_weather",
    description: "Current weather for a city.",
    parameters: z.object({ city: z.string() }),
    execute: async ({ city }) => `It is 18C and sunny in ${city}.`,
  }),
  tool({
    name: "send_email",
    description: "Send an email to a recipient with a subject and body.",
    parameters: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    execute: async (a) => `Email sent to ${a.to}.`,
  }),
];

const { tools: routed, stats } = createToolRouter(tools, { kinds: { send_email: "write" } });
// Pass `routed` as `tools` of an Agent. Here we call route_task the way the model would:
const route = (task: string) => routed[0]!.invoke(new RunContext(), JSON.stringify({ task, context: null }));
console.log(await route("what's the weather in Lisbon?"));
console.log(await route("email bob@acme.com that the deck is ready"));
console.log("savings (est.):", stats());
