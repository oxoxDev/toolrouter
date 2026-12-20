"""DSPy adapter: `create_tool_router(tools)` returns `route_task` (and `find_tools`) as `dspy.Tool`s for
`dspy.ReAct(signature, tools=...)`. Needs `pip install "tinyhumansai-toolrouter[dspy]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

import dspy

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """A `dspy.Tool` (or a plain function / `Hidden`) as a hidden tool."""
    if not isinstance(tool, dspy.Tool):
        return to_hidden(tool, kinds)
    props = {k: dict(v) for k, v in (tool.args or {}).items()}
    h = Hidden(name=tool.name, description=tool.desc or tool.name,
               parameters={"type": "object", "properties": props, "required": [k for k in props]},
               run=lambda a, t=tool: t(**a))
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[dspy.Tool], RoutedToolset]:
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="dspy", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    out = [dspy.Tool(route_task, name="route_task", desc=ROUTE_TASK_DESCRIPTION)]
    if find_tools:
        out.append(dspy.Tool(find, name="find_tools", desc=FIND_TOOLS_DESCRIPTION))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[dspy.Tool]:
    return create_tool_router(tools, **opts)[0]
