"""Google ADK adapter: `create_tool_router(tools)` returns `route_task` (and `find_tools`) as ADK
`FunctionTool`s for an `LlmAgent`. Needs `pip install "tinyhumansai-toolrouter[google-adk]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from google.adk.tools import BaseTool, FunctionTool

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def _lower_types(node: Any) -> Any:
    """ADK's `Schema` uses OpenAPI upper-case type names; JSON Schema wants lower case."""
    if isinstance(node, dict):
        return {k: (v.lower() if k == "type" and isinstance(v, str) else _lower_types(v)) for k, v in node.items()}
    if isinstance(node, list):
        return [_lower_types(v) for v in node]
    return node


def _schema(tool: BaseTool) -> Dict[str, Any]:
    decl = tool._get_declaration()
    if decl is not None:
        if getattr(decl, "parameters_json_schema", None):
            return dict(decl.parameters_json_schema)
        if decl.parameters is not None:
            return _lower_types(decl.parameters.model_dump(exclude_none=True, mode="json"))
    return {"type": "object", "properties": {}}


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """An ADK `FunctionTool` (or a plain function / `Hidden`) as a hidden tool. A function that takes a
    `tool_context` is not supported: routed tools run outside an ADK invocation."""
    if not isinstance(tool, FunctionTool):
        return to_hidden(tool, kinds)
    h = Hidden(name=tool.name, description=tool.description, parameters=_schema(tool),
               run=lambda a, t=tool: t.func(**a))
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[FunctionTool], RoutedToolset]:
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="google-adk", with_find=find_tools, **opts)

    def route_task(task: str, context: str = "") -> str:
        return ts.route(task, context or None)

    def find(query: str) -> str:
        return ts.find(query)

    route_task.__doc__ = ROUTE_TASK_DESCRIPTION
    find.__doc__ = FIND_TOOLS_DESCRIPTION
    find.__name__ = "find_tools"
    out = [FunctionTool(route_task)]
    if find_tools:
        out.append(FunctionTool(find))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[FunctionTool]:
    return create_tool_router(tools, **opts)[0]
