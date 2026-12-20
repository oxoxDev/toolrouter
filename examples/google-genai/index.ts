// Route two Gen AI SDK functions with ToolRouter. Needs TOOLROUTER_API_KEY; no Gemini key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-google-genai start
import { createToolRouter } from "@tinyhumansai/toolrouter/google-genai";

const router = createToolRouter(
  [
    {
      name: "get_weather",
      description: "Current weather for a city.",
      parametersJsonSchema: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
      run: async ({ city }) => `It is 18C and sunny in ${city}.`,
    },
    {
      name: "send_email",
      description: "Send an email to a recipient with a subject and body.",
      parametersJsonSchema: {
        type: "object",
        properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
        required: ["to", "subject", "body"],
      },
      run: async (a) => `Email sent to ${a.to}.`,
    },
  ],
  { kinds: { send_email: "write" } },
);

// With a model you would pass `router.tool` in `config.tools` of ai.models.generateContent(...).
// Here we answer two functionCalls the way the SDK's loop would:
for (const task of ["what's the weather in Lisbon?", "email bob@acme.com that the deck is ready"]) {
  const part = await router.handle({ name: "route_task", args: { task } });
  console.log(part.functionResponse?.response);
}
console.log("savings (est.):", router.stats());
