"""OpenAI Agents SDK adapter: `create_tool_router(tools)` returns `route_task` (and `find_tools`) as
`function_tool`s that stand in for `tools`. Needs `pip install "tinyhumansai-toolrouter[openai-agents]"`."""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional, Tuple

from agents import FunctionTool, function_tool
from agents.tool_context import ToolContext

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, callable_to_hidden, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """A `FunctionTool` (from `@function_tool`) or a plain function, as a hidden tool."""
    if not isinstance(tool, FunctionTool):
        return to_hidden(tool, kinds)

    async def run(args: Dict[str, Any], t: FunctionTool = tool) -> Any:
        raw = json.dumps(args)
        ctx = ToolContext(context=None, tool_name=t.name, tool_call_id="toolrouter", tool_arguments=raw)
        return await t.on_invoke_tool(ctx, raw)

    h = Hidden(name=tool.name, description=tool.description, parameters=tool.params_json_schema, run=run)
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[FunctionTool], RoutedToolset]:
    """Returns (function tools for your agent, the toolset whose `.stats()` is the savings tally)."""
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="openai-agents", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    out = [function_tool(route_task, name_override="route_task", description_override=ROUTE_TASK_DESCRIPTION)]
    if find_tools:
        out.append(function_tool(find, name_override="find_tools", description_override=FIND_TOOLS_DESCRIPTION))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[FunctionTool]:
    return create_tool_router(tools, **opts)[0]
