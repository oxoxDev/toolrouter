"""LangChain (Python) adapter: `router_tools(tools)` returns `route_task` and `find_tools` tools that
stand in for `tools` in your agent. Needs `pip install "tinyhumansai-toolrouter[langchain]"`."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from langchain_core.tools import BaseTool, StructuredTool

from .savings import FIND_TOOLS_DESCRIPTION, ROUTE_TASK_DESCRIPTION, Hidden, RoutedToolset


def _schema(tool: BaseTool) -> Dict[str, Any]:
    try:
        return tool.get_input_schema().model_json_schema()
    except Exception:
        return {"type": "object", "properties": getattr(tool, "args", {}) or {}}


def hide(tool: BaseTool, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    return Hidden(name=tool.name, description=tool.description, parameters=_schema(tool),
                  kind=(kinds or {}).get(tool.name), run=lambda args, t=tool: t.invoke(args))


def create_tool_router(tools: List[BaseTool], kinds: Optional[Dict[str, str]] = None, find_tools: bool = True,
                       **opts: Any) -> "tuple[List[BaseTool], RoutedToolset]":
    """Returns (tools for your agent, the toolset whose `.stats()` is the savings tally).
    `opts`: api_key, base_url, execute ("all"|"reads"|"none"), k, frontier_reads, input_usd_per_mtok, ..."""
    ts = RoutedToolset([hide(t, kinds) for t in tools], client_name="langchain", with_find=find_tools, **opts)

    def route_task(task: str, context: Optional[str] = None) -> str:
        return ts.route(task, context)

    out: List[BaseTool] = [StructuredTool.from_function(route_task, name="route_task",
                                                        description=ROUTE_TASK_DESCRIPTION)]
    if find_tools:
        def find_tools_fn(query: str) -> str:
            return ts.find(query)

        out.append(StructuredTool.from_function(find_tools_fn, name="find_tools", description=FIND_TOOLS_DESCRIPTION))
    return out, ts


def router_tools(tools: List[BaseTool], **opts: Any) -> List[BaseTool]:
    return create_tool_router(tools, **opts)[0]
