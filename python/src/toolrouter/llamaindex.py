"""LlamaIndex adapter: `create_tool_router(tools)` returns `route_task` (and `find_tools`) as `FunctionTool`s
for a `FunctionAgent` / `ReActAgent` / `AgentWorkflow`. Needs `pip install "tinyhumansai-toolrouter[llamaindex]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from llama_index.core.tools import BaseTool, FunctionTool

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset, to_hidden


def hide(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """A LlamaIndex tool (or a plain function / `Hidden`) as a hidden tool."""
    if not isinstance(tool, BaseTool):
        return to_hidden(tool, kinds)
    md = tool.metadata
    try:
        schema = md.get_parameters_dict()
    except Exception:
        schema = {"type": "object", "properties": {}}

    def run(args: Dict[str, Any], t: BaseTool = tool) -> Any:
        out = t.call(**args)
        return getattr(out, "content", out)

    h = Hidden(name=md.name or "", description=md.description or "", parameters=schema, run=run)
    if h.name in (kinds or {}):
        h.kind = kinds[h.name]  # type: ignore[index]
    return h


def create_tool_router(tools: List[Any], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> Tuple[List[FunctionTool], RoutedToolset]:
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="llamaindex", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    def find(query: str) -> str:
        return ts.find(query)

    out = [FunctionTool.from_defaults(fn=route_task, name="route_task", description=ROUTE_TASK_DESCRIPTION)]
    if find_tools:
        out.append(FunctionTool.from_defaults(fn=find, name="find_tools", description=FIND_TOOLS_DESCRIPTION))
    return out, ts


def router_tools(tools: List[Any], **opts: Any) -> List[FunctionTool]:
    return create_tool_router(tools, **opts)[0]
