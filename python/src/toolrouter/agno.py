"""Agno adapter: `create_tool_router(tools)` returns `route_task` (and `find_tools`) as Agno `Function`s
for an `Agent(tools=...)`. Needs `pip install "tinyhumansai-toolrouter[agno]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from agno.tools import Function, Toolkit

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> List[Hidden]:
    """An Agno `Function`, `Toolkit` (one hidden tool per function), plain function or `Hidden`."""
    if isinstance(tool, Toolkit):
        return [h for f in tool.get_functions().values() for h in hide(f, kinds)]
    if not isinstance(tool, Function):
        return [to_hidden(tool, kinds)]
    fn = tool.model_copy()
    try:
        fn.process_entrypoint()  # fills `parameters` from the signature when it was not given
    except Exception:
        pass
    run = fn.entrypoint
    if run is None:
        raise ValueError(f"toolrouter: Agno function {tool.name!r} has no entrypoint to run")
    h = Hidden(name=fn.name, description=fn.description or fn.name,
               parameters={k: v for k, v in (fn.parameters or {}).items() if k != "additionalProperties"}
               or {"type": "object", "properties": {}},
               run=lambda a, f=run: f(**a))
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return [h]


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[Function], RoutedToolset]:
    hidden = [h for t in tools for h in hide(t, kinds)]
    ts = RoutedToolset(hidden, client_name="agno", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    out = [Function(name="route_task", description=ROUTE_TASK_DESCRIPTION, entrypoint=route_task)]
    if find_tools:
        out.append(Function(name="find_tools", description=FIND_TOOLS_DESCRIPTION, entrypoint=find))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[Function]:
    return create_tool_router(tools, **opts)[0]
