"""Hide tools from the model, route a task to one of them, and tally what that saves.

Formula (https://toolrouter.tinyhumans.ai/docs/Savings):
  tokens_saved = max(0, context_tokens - replacement_tokens) * frontier_reads
  cost_saved   = tokens_saved * input_usd_per_mtok / 1e6
Only `call` and `clarify` decisions count; an `agent` hand-back counts zero.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
import inspect
import json
import typing
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any, Callable, Dict, List, Optional

from .client import Decision, RouterSession, ToolRouter

ROUTE_TASK_DESCRIPTION = (
    "Do a task with your connected tools. Describe the task in plain words with every detail the user gave "
    "(names, ids, dates, text); the router picks the right tool, fills its arguments and runs it. "
    "If it answers with a question, ask the user. Call it once per task."
)
FIND_TOOLS_DESCRIPTION = "List the connected tools that could do a task (names and descriptions), without running anything."
_TASK_SCHEMA = {"type": "object", "properties": {"task": {"type": "string"}, "context": {"type": "string"}},
                "required": ["task"]}
_FIND_SCHEMA = {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}


@dataclass
class Hidden:
    """A tool the model no longer sees: its definition for the router and how to run it."""

    name: str
    description: str
    run: Callable[[Dict[str, Any]], Any]
    parameters: Optional[Dict[str, Any]] = None
    kind: Optional[str] = None  # "read" | "write"
    integration: Optional[str] = None

    def wire(self) -> Dict[str, Any]:
        t: Dict[str, Any] = {"name": self.name, "description": self.description,
                             "parameters": self.parameters or {"type": "object", "properties": {}}}
        if self.kind:
            t["kind"] = self.kind
        if self.integration:
            t["integration"] = self.integration
        return t


@dataclass
class RouterToolSpec:
    """One of the router's own tools (`route_task`, `find_tools`) in framework-neutral form."""

    name: str
    description: str
    parameters: Dict[str, Any]
    fn: Callable[..., str]


_JSON_TYPES = {str: "string", int: "integer", float: "number", bool: "boolean", list: "array", dict: "object"}


def _json_type(tp: Any) -> Dict[str, Any]:
    origin = typing.get_origin(tp)
    if origin is typing.Union:
        args = [a for a in typing.get_args(tp) if a is not type(None)]
        return _json_type(args[0]) if len(args) == 1 else {}
    if origin in (list, typing.List):
        a = typing.get_args(tp)
        return {"type": "array", "items": _json_type(a[0]) if a else {}}
    if origin in (dict, typing.Dict):
        return {"type": "object"}
    return {"type": _JSON_TYPES[tp]} if tp in _JSON_TYPES else {}


def callable_to_hidden(fn: Callable[..., Any], name: Optional[str] = None, description: Optional[str] = None,
                       kind: Optional[str] = None, parameters: Optional[Dict[str, Any]] = None) -> Hidden:
    """Wrap a plain function as a hidden tool; the schema comes from its signature and type hints."""
    sig = inspect.signature(fn)
    try:
        hints = typing.get_type_hints(fn)
    except Exception:
        hints = {}
    props: Dict[str, Any] = {}
    required: List[str] = []
    for p in sig.parameters.values():
        if p.kind in (p.VAR_POSITIONAL, p.VAR_KEYWORD):
            continue
        props[p.name] = _json_type(hints.get(p.name, str)) if p.name in hints else {}
        if p.default is inspect.Parameter.empty:
            required.append(p.name)
    schema = parameters or {"type": "object", "properties": props, **({"required": required} if required else {})}
    return Hidden(name=name or fn.__name__, description=description or inspect.getdoc(fn) or fn.__name__,
                  run=lambda a, f=fn: f(**a), parameters=schema, kind=kind)


def to_hidden(tool: Any, kinds: Optional[Dict[str, str]] = None) -> Hidden:
    """Accept a Hidden, a plain function, or a dict {name, description, parameters, run, kind}."""
    kinds = kinds or {}
    if isinstance(tool, Hidden):
        h = tool
    elif callable(tool):
        h = callable_to_hidden(tool)
    elif isinstance(tool, dict) and callable(tool.get("run")):
        h = Hidden(name=tool["name"], description=tool.get("description", ""), run=lambda a, f=tool["run"]: f(**a),
                   parameters=tool.get("parameters"), kind=tool.get("kind"), integration=tool.get("integration"))
    else:
        raise TypeError(f"toolrouter: cannot route {tool!r}; pass a Hidden, a function or a dict with `run`")
    if h.name in kinds:
        h.kind = kinds[h.name]
    return h


def resolve(out: Any) -> Any:
    """Await a coroutine result from a tool (async tools are common in agent frameworks)."""
    if not inspect.isawaitable(out):
        return out

    async def _wait() -> Any:
        return await out

    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(_wait())
    with concurrent.futures.ThreadPoolExecutor(1) as ex:  # a loop is already running in this thread
        return ex.submit(asyncio.run, _wait()).result()


def estimate_tokens(tools: List[Dict[str, Any]]) -> int:
    """4 characters per token over the JSON of each definition (same estimate as the router server)."""
    chars = 0
    for t in tools:
        chars += len(json.dumps({"name": t["name"], "description": t.get("description", ""),
                                 "input_schema": t.get("parameters") or {}}, separators=(",", ":")))
    return -(-chars // 4)


@dataclass
class SavingsTally:
    routes: int = 0
    counted: int = 0
    context_tokens: int = 0
    tokens_saved: int = 0
    cost_saved_usd: float = 0.0


class RoutedToolset:
    """Route over `tools`; `route(task)` returns the text to give the model."""

    def __init__(self, tools: List[Hidden], client_name: str, api_key: Optional[str] = None,
                 base_url: Optional[str] = None, client: Optional[ToolRouter] = None,
                 transport: Any = None, execute: str = "all", k: Optional[int] = None,
                 frontier_reads: int = 2, input_usd_per_mtok: float = 3.0,
                 frontier_model: Optional[str] = None, replacement_tokens: Optional[int] = None,
                 with_find: bool = True):
        if not tools:
            raise ValueError("toolrouter: no tools to route")
        self.tools = {t.name: t for t in tools}
        self.client_name = client_name
        self.client = client or ToolRouter(api_key=api_key, base_url=base_url, client_name=client_name,
                                           transport=transport)
        wire = [t.wire() for t in tools]
        self.session = RouterSession(self.client, wire, metadata={"client": client_name})
        self.execute = execute
        self.k = k
        self.frontier_reads = frontier_reads
        self.price = input_usd_per_mtok
        self.frontier_model = frontier_model
        self.context_tokens = estimate_tokens(wire)
        self.replacement_tokens = replacement_tokens if replacement_tokens is not None else estimate_tokens(
            [{"name": "route_task", "description": ROUTE_TASK_DESCRIPTION, "parameters": _TASK_SCHEMA}]
            + ([{"name": "find_tools", "description": FIND_TOOLS_DESCRIPTION, "parameters": _FIND_SCHEMA}]
               if with_find else []))
        self.tally = SavingsTally(context_tokens=self.context_tokens)
        self.last_savings: Optional[Dict[str, Any]] = None  # the router's `savings` object for the latest route

    def baseline(self) -> Dict[str, Any]:
        b: Dict[str, Any] = {"client": self.client_name, "context_tokens": self.context_tokens,
                             "replacement_tokens": self.replacement_tokens,
                             "frontier_reads": self.frontier_reads, "input_usd_per_mtok": self.price}
        if self.frontier_model:
            b["frontier_model"] = self.frontier_model
        return b

    def route(self, task: str, context: Optional[str] = None) -> str:
        d: Decision = self.session.route(
            task, context=context, now=datetime.now(timezone.utc).isoformat(),
            options={"k": self.k} if self.k else None, baseline=self.baseline())
        counts = d.decision != "agent"
        sv = d.savings or {}
        self.last_savings = d.savings
        saved = sv.get("tokens_saved")
        if saved is None:
            saved = max(0, self.context_tokens - self.replacement_tokens) * self.frontier_reads if counts else 0
        cost = sv.get("cost_saved_usd")
        if cost is None:
            cost = saved * self.price / 1e6
        self.tally.routes += 1
        self.tally.counted += 1 if counts else 0
        self.tally.tokens_saved += int(saved)
        self.tally.cost_saved_usd += float(cost)
        return self._act(d)

    def find(self, query: str, k: int = 8) -> str:
        s = self.session.shortlist(query, k)
        return "\n".join(f"{t['name']}: {t.get('description', '')}" for t in s.get("tools", [])) or "No matching tools."

    def router_tools(self, find_tools: bool = True) -> List[RouterToolSpec]:
        """`route_task` (and `find_tools`) as neutral specs that adapters wrap in the framework's tool type."""
        specs = [RouterToolSpec("route_task", ROUTE_TASK_DESCRIPTION, _TASK_SCHEMA,
                                lambda task, context=None: self.route(task, context))]
        if find_tools:
            specs.append(RouterToolSpec("find_tools", FIND_TOOLS_DESCRIPTION, _FIND_SCHEMA,
                                        lambda query: self.find(query)))
        return specs

    def stats(self) -> SavingsTally:
        return SavingsTally(**self.tally.__dict__)

    def _act(self, d: Decision) -> str:
        if d.decision == "clarify":
            return "Need more information: " + (d.question or f"What {', '.join(d.missing) or 'details'} should I use?")
        if d.decision != "call" or not d.tool:
            near = f" (closest: {', '.join(d.tools)})." if d.tools else "."
            return "No single tool does this. Split the task into smaller steps, or use find_tools to see what is available" + near
        tool = self.tools.get(d.tool)
        why = ("the tool has no executor" if tool is None else "execution is off" if self.execute == "none"
               else "writes need confirmation" if self.execute == "reads" and d.kind != "read" else None)
        if why or tool is None:
            return f"Not run ({why}). Ask the user to confirm, then do it yourself: {d.tool} {json.dumps(d.args)}"
        try:
            out = resolve(tool.run(d.args))
        except Exception as e:  # tool errors go to the model, not up the stack
            return f"Error running {d.tool}: {e}"
        if isinstance(out, str):
            return out
        if out is None:
            return "Done."
        try:
            return json.dumps(out)
        except (TypeError, ValueError):
            return str(out)
