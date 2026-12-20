"""AutoGen (autogen-agentchat 0.4+) adapter: `create_tool_router(tools)` returns `route_task` (and
`find_tools`) as `FunctionTool`s for an `AssistantAgent`. Needs `pip install "tinyhumansai-toolrouter[autogen]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from autogen_core import CancellationToken
from autogen_core.tools import BaseTool, FunctionTool

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """An AutoGen tool (or a plain function / `Hidden`) as a hidden tool."""
    if not isinstance(tool, BaseTool):
        return to_hidden(tool, kinds)
    schema = dict(tool.schema.get("parameters") or {"type": "object", "properties": {}})

    async def run(args: Dict[str, Any], t: BaseTool = tool) -> Any:
        return t.return_value_as_string(await t.run_json(args, CancellationToken()))

    h = Hidden(name=tool.name, description=tool.description, parameters=schema, run=run)
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[FunctionTool], RoutedToolset]:
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="autogen", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    out = [FunctionTool(route_task, ROUTE_TASK_DESCRIPTION, name="route_task")]
    if find_tools:
        out.append(FunctionTool(find, FIND_TOOLS_DESCRIPTION, name="find_tools"))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[FunctionTool]:
    return create_tool_router(tools, **opts)[0]
