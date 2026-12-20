import type { ChatMessage, LLMChatParamsNonStreaming, LLMChatParamsStreaming, LLMMetadata, BaseTool } from "@llamaindex/core/llms";
import { ToolCallLLM } from "@llamaindex/core/llms";
import { FunctionTool } from "@llamaindex/core/tools";
import { mockCatalog } from "@tinyhumansai/toolrouter-testkit";

/** The testkit's mock catalog as LlamaIndex FunctionTools (JSON Schema parameters), plus the call log. */
export function llamaCatalog() {
  const cat = mockCatalog();
  const tools = cat.tools.map(
    (t) =>
      FunctionTool.from((args: any) => t.run(args) as never, {
        name: t.name,
        description: t.description,
        parameters: t.parameters as never,
      }) as any,
  );
  return { tools, calls: cat.calls, kinds: Object.fromEntries(cat.tools.map((t) => [t.name, t.kind])) as Record<string, "read" | "write"> };
}

export interface Turn {
  text?: string;
  toolCalls?: { id: string; name: string; input: Record<string, unknown> }[];
}

/** A minimal tool-calling LLM: `script` answers each call, given the messages and the tools offered. */
export class ScriptedLLM extends ToolCallLLM {
  supportToolCall = true;
  metadata: LLMMetadata = { model: "scripted", temperature: 0, topP: 1, contextWindow: 8000, tokenizer: undefined, structuredOutput: false };
  /** Names of the tools offered on each call. */
  offered: string[][] = [];
  /** The messages of each call. */
  seen: ChatMessage[][] = [];
  constructor(private script: (messages: ChatMessage[], n: number) => Turn) {
    super();
  }
  chat(p: LLMChatParamsStreaming): Promise<AsyncIterable<any>>;
  chat(p: LLMChatParamsNonStreaming): Promise<any>;
  async chat(p: any): Promise<any> {
    this.offered.push(((p.tools ?? []) as BaseTool[]).map((t) => t.metadata.name));
    this.seen.push(p.messages);
    const turn = this.script(p.messages, this.offered.length - 1);
    const options = turn.toolCalls ? { toolCall: turn.toolCalls } : undefined;
    if (p.stream) {
      return (async function* () {
        yield { raw: null, delta: turn.text ?? "", options };
      })();
    }
    return { raw: null, message: { role: "assistant", content: turn.text ?? "", options } };
  }
}
