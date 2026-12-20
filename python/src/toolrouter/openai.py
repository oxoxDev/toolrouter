"""OpenAI Python SDK helper (Chat Completions and Responses function calling). The module needs no import of
`openai`: it gives you the two tool definitions and runs the calls the model makes.

    router = create_tool_router([get_weather, send_email])
    text = router.run_chat(client, "gpt-4o-mini", [{"role": "user", "content": "weather in Paris?"}])

or drive the loop yourself with `router.tools` and `router.run_tool_calls(message.tool_calls)`.
Install the SDK with `pip install "tinyhumansai-toolrouter[openai]"`.
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional

from .savings import RoutedToolset, to_hidden


class OpenAIToolRouter:
    def __init__(self, toolset: RoutedToolset, find_tools: bool = True):
        self.toolset = toolset
        self._specs = {s.name: s for s in toolset.router_tools(find_tools)}

    @property
    def tools(self) -> List[Dict[str, Any]]:
        """For `chat.completions.create(tools=...)`."""
        return [{"type": "function", "function": {"name": s.name, "description": s.description,
                                                  "parameters": s.parameters}} for s in self._specs.values()]

    @property
    def responses_tools(self) -> List[Dict[str, Any]]:
        """For `responses.create(tools=...)`."""
        return [{"type": "function", "name": s.name, "description": s.description, "parameters": s.parameters}
                for s in self._specs.values()]

    def stats(self):
        return self.toolset.stats()

    def handle(self, name: str, arguments: Any) -> str:
        """Run one router tool call; `arguments` is the model's JSON string or a dict."""
        spec = self._specs.get(name)
        if spec is None:
            return f"Unknown tool {name}. Only {', '.join(self._specs)} are available."
        try:
            args = json.loads(arguments) if isinstance(arguments, str) and arguments else (arguments or {})
        except ValueError:
            return "Invalid JSON arguments."
        try:
            return spec.fn(**args)
        except TypeError as e:
            return f"Bad arguments for {name}: {e}"

    def run_tool_calls(self, tool_calls: List[Any]) -> List[Dict[str, Any]]:
        """Chat Completions: the `role: tool` messages that answer `message.tool_calls`."""
        return [{"role": "tool", "tool_call_id": c.id, "content": self.handle(c.function.name, c.function.arguments)}
                for c in tool_calls or []]

    def run_response_calls(self, output: List[Any]) -> List[Dict[str, Any]]:
        """Responses API: the `function_call_output` items that answer the `function_call` items in `output`."""
        return [{"type": "function_call_output", "call_id": i.call_id, "output": self.handle(i.name, i.arguments)}
                for i in output if getattr(i, "type", None) == "function_call"]

    def run_chat(self, client: Any, model: str, messages: List[Dict[str, Any]], max_turns: int = 6,
                 **create: Any) -> str:
        """Chat Completions loop: call the model, run router calls, repeat until it answers in text."""
        msgs = list(messages)
        for _ in range(max_turns):
            resp = client.chat.completions.create(model=model, messages=msgs, tools=self.tools, **create)
            msg = resp.choices[0].message
            if not msg.tool_calls:
                return msg.content or ""
            msgs.append({"role": "assistant", "content": msg.content, "tool_calls": [
                {"id": c.id, "type": "function", "function": {"name": c.function.name,
                                                              "arguments": c.function.arguments}}
                for c in msg.tool_calls]})
            msgs.extend(self.run_tool_calls(msg.tool_calls))
        return ""

    def run_responses(self, client: Any, model: str, input: Any, max_turns: int = 6, **create: Any) -> str:
        """Responses API loop; returns `output_text`."""
        items: List[Any] = [{"role": "user", "content": input}] if isinstance(input, str) else list(input)
        for _ in range(max_turns):
            resp = client.responses.create(model=model, input=items, tools=self.responses_tools, **create)
            outs = self.run_response_calls(resp.output)
            if not outs:
                return resp.output_text
            items.extend(resp.output)
            items.extend(outs)
        return ""


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> OpenAIToolRouter:
    """`tools`: plain functions, `Hidden`s or {name, description, parameters, run} dicts."""
    ts = RoutedToolset([to_hidden(t, kinds) for t in tools], client_name="openai-sdk", with_find=find_tools, **opts)
    return OpenAIToolRouter(ts, find_tools)
