// Route two Mastra tools with ToolRouter. Needs TOOLROUTER_API_KEY; no LLM key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-mastra start
import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { createToolRouter } from "@tinyhumansai/toolrouter-mastra";

const tools = {
  get_weather: createTool({
    id: "get_weather",
    description: "Current weather for a city.",
    inputSchema: z.object({ city: z.string() }),
    execute: async ({ city }) => `It is 18C and sunny in ${city}.`,
  }),
  send_email: createTool({
    id: "send_email",
    description: "Send an email to a recipient with a subject and body.",
    inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    execute: async (a) => `Email sent to ${a.to}.`,
  }),
};

const { tools: routed, stats } = createToolRouter(tools, { kinds: { send_email: "write" } });
// Give `routed` to `new Agent({ tools: routed, ... })`. Here we call route_task the way a model would:
console.log(await routed.route_task.execute({ task: "what's the weather in Lisbon?" }, {}));
console.log(await routed.route_task.execute({ task: "email bob@acme.com that the deck is ready" }, {}));
console.log("savings (est.):", stats());
