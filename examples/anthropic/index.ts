// Route two Anthropic-SDK tools with ToolRouter. Needs TOOLROUTER_API_KEY; no Anthropic key.
//   TOOLROUTER_API_KEY=trk_… pnpm --filter toolrouter-example-anthropic start
import { createToolRouter } from "@tinyhumansai/toolrouter-anthropic";

const router = createToolRouter(
  [
    {
      name: "get_weather",
      description: "Current weather for a city.",
      input_schema: { type: "object", properties: { city: { type: "string" } }, required: ["city"] },
      run: async ({ city }) => `It is 18C and sunny in ${city}.`,
    },
    {
      name: "send_email",
      description: "Send an email to a recipient with a subject and body.",
      input_schema: {
        type: "object",
        properties: { to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
        required: ["to", "subject", "body"],
      },
      run: async (a) => `Email sent to ${a.to}.`,
    },
  ],
  { kinds: { send_email: "write" } },
);

// With a model you would pass `router.tools` to client.beta.messages.toolRunner(...), or send
// `router.definitions` to client.messages.create and answer tool_use blocks with `router.handle`.
// Here we answer two tool_use blocks the way the loop would:
for (const task of ["what's the weather in Lisbon?", "email bob@acme.com that the deck is ready"]) {
  const r = await router.handle({ id: "toolu_1", name: "route_task", input: { task } });
  console.log(r.content);
}
console.log("savings (est.):", router.stats());
