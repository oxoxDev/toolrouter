"""Pydantic AI adapter: `create_tool_router(tools)` returns a `FunctionToolset` with `route_task` (and
`find_tools`) that stands in for `tools`. Needs `pip install "tinyhumansai-toolrouter[pydantic-ai]"`.

    toolset, router = create_tool_router([get_weather, send_email])
    agent = Agent("openai:gpt-4o-mini", toolsets=[toolset])
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from pydantic_ai import Tool
from pydantic_ai.toolsets import FunctionToolset

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """A pydantic-ai `Tool` (or a plain function / `Hidden`) as a hidden tool."""
    if not isinstance(tool, Tool):
        return to_hidden(tool, kinds)
    if tool.takes_ctx:
        raise ValueError(f"toolrouter: tool {tool.name!r} takes a RunContext; routed tools run outside a run, "
                         "so give it a plain function instead")
    h = Hidden(name=tool.name, description=tool.description or tool.name,
               parameters=tool.function_schema.json_schema, run=lambda a, t=tool: t.function(**a))
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[FunctionToolset, RoutedToolset]:
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="pydantic-ai", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    router_tools = [Tool(route_task, name="route_task", description=ROUTE_TASK_DESCRIPTION)]
    if find_tools:
        router_tools.append(Tool(find, name="find_tools", description=FIND_TOOLS_DESCRIPTION))
    return FunctionToolset(router_tools), ts


def router_toolset(tools: List[Any], **opts: Any) -> FunctionToolset:
    return create_tool_router(tools, **opts)[0]
