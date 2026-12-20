import { createTool } from "@mastra/core/tools";
import { jsonSchema } from "ai";
import { mockCatalog } from "@tinyhumansai/toolrouter-testkit";

/** The testkit's mock catalog as Mastra tools (JSON Schema input), keyed by name, plus the call log. */
export function mastraCatalog() {
  const cat = mockCatalog();
  const tools = Object.fromEntries(
    cat.tools.map((t) => [
      t.name,
      createTool({
        id: t.name,
        description: t.description,
        inputSchema: jsonSchema(t.parameters as never) as never,
        execute: (async (args: unknown) => t.run(args as Record<string, unknown>)) as never,
      }),
    ]),
  );
  return { tools, calls: cat.calls, kinds: Object.fromEntries(cat.tools.map((t) => [t.name, t.kind])) as Record<string, "read" | "write"> };
}
