// Route two LangChain tools with ToolRouter. Needs TOOLROUTER_API_KEY; no LLM key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-langchain start
import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import { createToolRouter } from "@tinyhumansai/toolrouter/langchain";

const tools = [
  new DynamicStructuredTool({
    name: "get_weather",
    description: "Current weather for a city.",
    schema: z.object({ city: z.string() }),
    func: async ({ city }) => `It is 18C and sunny in ${city}.`,
  }),
  new DynamicStructuredTool({
    name: "send_email",
    description: "Send an email to a recipient with a subject and body.",
    schema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    func: async (a) => `Email sent to ${a.to}.`,
  }),
];

const { tools: routed, stats } = createToolRouter(tools, { kinds: { send_email: "write" } });
// Give `routed` to your agent. Here we call route_task the way a model would:
console.log(await routed[0]!.invoke({ task: "what's the weather in Lisbon?" }));
console.log(await routed[0]!.invoke({ task: "email bob@acme.com that the deck is ready" }));
console.log("savings (est.):", stats());
