// Route two AI SDK tools with ToolRouter. Needs TOOLROUTER_API_KEY; no LLM key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-ai-sdk start
import { tool } from "ai";
import { z } from "zod";
import { createToolRouter } from "@tinyhumansai/toolrouter/ai-sdk";

const tools = {
  get_weather: tool({
    description: "Current weather for a city.",
    inputSchema: z.object({ city: z.string() }),
    execute: async ({ city }) => `It is 18C and sunny in ${city}.`,
  }),
  send_email: tool({
    description: "Send an email to a recipient with a subject and body.",
    inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    execute: async (a) => `Email sent to ${a.to}.`,
  }),
};

const { tools: routed, stats } = await createToolRouter(tools, { kinds: { send_email: "write" } });
// Pass `routed` as `tools` to generateText. Here we call route_task the way a model would:
const opts = { toolCallId: "1", messages: [] };
console.log(await routed.route_task!.execute!({ task: "what's the weather in Lisbon?" }, opts));
console.log(await routed.route_task!.execute!({ task: "email bob@acme.com that the deck is ready" }, opts));
console.log("savings (est.):", stats());
