# toolrouter (Python)

Python client for [ToolRouter](https://toolrouter.tinyhumans.ai): send a task in plain words, get back
the one tool call that does it (or a question, or a hand-off to an agent), and see what it saves.
Standard library only; an adapter per agent framework is an optional extra.

```sh
# The PyPI distribution is `tinyhumansai-toolrouter`; you still `import toolrouter`.
pip install tinyhumansai-toolrouter                   # client
pip install "tinyhumansai-toolrouter[langchain]"      # + an adapter: langchain, crewai, openai-agents, pydantic-ai,
                                         #   llamaindex, autogen, google-adk, smolagents, agno, anthropic,
                                         #   openai, dspy (see Frameworks)
export TOOLROUTER_API_KEY=trk_…          # https://toolrouter.tinyhumans.ai/dashboard
```

## Quickstart

```python
from toolrouter import ToolRouter, RouterSession

client = ToolRouter()                    # reads TOOLROUTER_API_KEY
session = RouterSession(client, [
    {"name": "send_email", "description": "Send an email.", "kind": "write",
     "parameters": {"type": "object", "required": ["to", "body"],
                    "properties": {"to": {"type": "string"}, "body": {"type": "string"}}}},
    # ... all your tools
])
d = session.route("email bob@acme.com that the deck is ready")
print(d.decision, d.tool, d.args)        # call send_email {'to': 'bob@acme.com', 'body': ...}
print(client.savings(days=30))           # tokens and cost saved over 30 days (est.)
```

`decision` is `call` (run `tool` with `args`), `clarify` (ask `question`) or `agent` (no single tool
fits; hand the task to an agent starting with `tools`). The router never runs anything: you do.

## Frameworks

Each adapter replaces your tool list with `route_task` (and `find_tools`) in the framework's own tool type,
runs the tool the router picks with your code, and sends the hidden definitions as the savings baseline.
Every one has `create_tool_router(tools, **opts)` returning `(router tools, toolset)`; `toolset.stats()` is the tally.

| Framework | Install | Module | Example | Docs |
|---|---|---|---|---|
| LangChain, LangGraph | `tinyhumansai-toolrouter[langchain]` | `toolrouter.langchain` | [python-langchain](../examples/python-langchain) | [page](../docs/LangChain-Python.md) |
| CrewAI | `tinyhumansai-toolrouter[crewai]` | `toolrouter.crewai` | [python-crewai](../examples/python-crewai) | [page](../docs/CrewAI.md) |
| OpenAI Agents SDK | `tinyhumansai-toolrouter[openai-agents]` | `toolrouter.openai_agents` | [python-openai-agents](../examples/python-openai-agents) | [page](../docs/OpenAI-Agents-Python.md) |
| Pydantic AI | `tinyhumansai-toolrouter[pydantic-ai]` | `toolrouter.pydantic_ai` | [python-pydantic-ai](../examples/python-pydantic-ai) | [page](../docs/Pydantic-AI.md) |
| LlamaIndex | `tinyhumansai-toolrouter[llamaindex]` | `toolrouter.llamaindex` | [python-llamaindex](../examples/python-llamaindex) | [page](../docs/LlamaIndex.md) |
| AutoGen (AgentChat) | `tinyhumansai-toolrouter[autogen]` | `toolrouter.autogen` | [python-autogen](../examples/python-autogen) | [page](../docs/AutoGen.md) |
| Google ADK | `tinyhumansai-toolrouter[google-adk]` | `toolrouter.google_adk` | [python-google-adk](../examples/python-google-adk) | [page](../docs/Google-ADK.md) |
| smolagents | `tinyhumansai-toolrouter[smolagents]` | `toolrouter.smolagents` | [python-smolagents](../examples/python-smolagents) | [page](../docs/smolagents.md) |
| Agno | `tinyhumansai-toolrouter[agno]` | `toolrouter.agno` | [python-agno](../examples/python-agno) | [page](../docs/Agno.md) |
| Anthropic SDK | `tinyhumansai-toolrouter[anthropic]` | `toolrouter.anthropic` | [python-anthropic](../examples/python-anthropic) | [page](../docs/Anthropic-SDK-Python.md) |
| OpenAI SDK | `tinyhumansai-toolrouter[openai]` | `toolrouter.openai` | [python-openai](../examples/python-openai) | [page](../docs/OpenAI-SDK-Python.md) |
| DSPy | `tinyhumansai-toolrouter[dspy]` | `toolrouter.dspy` | [python-dspy](../examples/python-dspy) | [page](../docs/DSPy.md) |

```python
from toolrouter.langchain import create_tool_router     # or toolrouter.pydantic_ai, toolrouter.agno, ...

tools, router = create_tool_router(my_tools)             # route_task + find_tools in place of my_tools
agent = create_agent("openai:gpt-4o-mini", tools)        # langchain.agents.create_agent
...
print(router.stats())                                    # SavingsTally(routes=3, tokens_saved=..., cost_saved_usd=...)
```

`tools` may be the framework's own tool objects, plain typed functions (the schema comes from the signature
and type hints), `Hidden(...)` or `{name, description, parameters, run}` dicts. The plain SDK helpers
(`toolrouter.openai`, `toolrouter.anthropic`) give you `router.tools` for the request, `router.run_tool_calls(...)` /
`router.run_tool_uses(...)` for the model's calls, and `router.run_chat(...)` / `router.run(...)` for the whole loop.

Options on all of them: `execute="all" | "reads" | "none"` (default `all`; `reads` returns writes as "not run, ask
the user to confirm"), `kinds={"send_email": "write"}`, `k`, `api_key`, `base_url`, `frontier_reads`,
`input_usd_per_mtok`, `find_tools=False`. Requests carry `X-ToolRouter-Client: <framework>/<version>`
(`langchain`, `crewai`, `openai-agents`, `pydantic-ai`, `llamaindex`, `autogen`, `google-adk`, `smolagents`,
`agno`, `anthropic-sdk`, `openai-sdk`, `dspy`; `python` for the bare client) and `User-Agent: toolrouter-python/<version>`.

## What you save

Tools you route are tool definitions the model no longer carries in its prompt or reads on each step
of a tool turn. The adapters measure them (about 4 characters per token), send that as the baseline
with each route, and the router reports tokens saved, the percentage saved and cost saved (est.).
`agent` hand-backs count zero tokens saved; the percentage is `tokens_saved / (context_tokens * frontier_reads)`,
and a tally's is the ratio of its sums. Method: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

## Develop

```sh
uv venv .venv && uv pip install -e ".[test]"          # core only: framework tests skip
uv pip install -e ".[test,langchain,crewai,openai-agents,pydantic-ai,llamaindex,autogen,google-adk,smolagents,agno,anthropic,openai,dspy]" langchain langgraph langchain-openai
.venv/bin/pytest                                       # no network; each framework test skips if its extra is missing
set -a; . live.env; set +a                             # TOOLROUTER_URL, TOOLROUTER_API_KEY, OPENROUTER_API_KEY
LIVE=1 .venv/bin/pytest tests/test_live.py -v          # real agent per framework, real model, hosted router (cents)
```

Three levels per framework: unit tests with a fake router transport; an offline test that runs the **real
framework package** with its own fake model (`FakeMessagesListChatModel`, `FunctionModel`, `ReplayChatCompletionClient`,
an httpx mock behind the real OpenAI client, ...) and proves the loop calls `route_task` and your real tool runs;
and the live end-to-end test.
