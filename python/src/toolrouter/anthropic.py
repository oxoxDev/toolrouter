"""Anthropic Python SDK helper (Messages API tool use). The module needs no import of `anthropic`: it gives
you the two tool definitions and runs the `tool_use` blocks the model returns.

    router = create_tool_router([get_weather, send_email])
    text = router.run(client, "claude-haiku-4-5", [{"role": "user", "content": "weather in Paris?"}])

or drive the loop yourself with `router.tools` and `router.run_tool_uses(response.content)`.
Install the SDK with `pip install "tinyhumansai-toolrouter[anthropic]"`.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from .savings import RoutedToolset, to_hidden


class AnthropicToolRouter:
    def __init__(self, toolset: RoutedToolset, find_tools: bool = True):
        self.toolset = toolset
        self._specs = {s.name: s for s in toolset.router_tools(find_tools)}

    @property
    def tools(self) -> List[Dict[str, Any]]:
        """For `messages.create(tools=...)`."""
        return [{"name": s.name, "description": s.description, "input_schema": s.parameters}
                for s in self._specs.values()]

    def stats(self):
        return self.toolset.stats()

    def handle(self, name: str, tool_input: Dict[str, Any]) -> str:
        spec = self._specs.get(name)
        if spec is None:
            return f"Unknown tool {name}. Only {', '.join(self._specs)} are available."
        try:
            return spec.fn(**(tool_input or {}))
        except TypeError as e:
            return f"Bad arguments for {name}: {e}"

    def run_tool_uses(self, content: List[Any]) -> List[Dict[str, Any]]:
        """The `tool_result` blocks (a user message's content) that answer the `tool_use` blocks in `content`."""
        return [{"type": "tool_result", "tool_use_id": b.id, "content": self.handle(b.name, b.input)}
                for b in content if getattr(b, "type", None) == "tool_use"]

    def run(self, client: Any, model: str, messages: List[Dict[str, Any]], max_turns: int = 6,
            max_tokens: int = 1024, **create: Any) -> str:
        """Tool-use loop: call the model, run router calls, repeat until it answers in text."""
        msgs = list(messages)
        for _ in range(max_turns):
            resp = client.messages.create(model=model, max_tokens=max_tokens, messages=msgs, tools=self.tools,
                                          **create)
            results = self.run_tool_uses(resp.content)
            if not results:
                return "".join(getattr(b, "text", "") for b in resp.content if getattr(b, "type", None) == "text")
            msgs.append({"role": "assistant", "content": resp.content})
            msgs.append({"role": "user", "content": results})
        return ""


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> AnthropicToolRouter:
    """`tools`: plain functions, `Hidden`s or {name, description, parameters, run} dicts."""
    ts = RoutedToolset([to_hidden(t, kinds) for t in tools], client_name="anthropic-sdk", with_find=find_tools, **opts)
    return AnthropicToolRouter(ts, find_tools)
