// Route two Genkit tools with ToolRouter. Needs TOOLROUTER_API_KEY; no LLM key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-genkit start
import { genkit, z } from "genkit";
import { createToolRouter } from "@tinyhumansai/toolrouter/genkit";

const ai = genkit({});

const tools = [
  ai.defineTool(
    { name: "get_weather", description: "Current weather for a city.", inputSchema: z.object({ city: z.string() }) },
    async ({ city }) => `It is 18C and sunny in ${city}.`,
  ),
  ai.defineTool(
    {
      name: "send_email",
      description: "Send an email to a recipient with a subject and body.",
      inputSchema: z.object({ to: z.string(), subject: z.string(), body: z.string() }),
    },
    async (a) => `Email sent to ${a.to}.`,
  ),
];

const { tools: routed, stats } = createToolRouter(ai, tools, { kinds: { send_email: "write" } });
// Pass `routed` as `tools` to ai.generate. Here we call route_task the way a model would:
const [routeTask] = routed;
console.log(await routeTask!({ task: "what's the weather in Lisbon?" }));
console.log(await routeTask!({ task: "email bob@acme.com that the deck is ready" }));
console.log("savings (est.):", stats());
