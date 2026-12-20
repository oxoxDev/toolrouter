# toolrouter (Python)

Python client for [ToolRouter](https://toolrouter.tinyhumans.ai): send a task in plain words, get back
the one tool call that does it (or a question, or a hand-off to an agent), and see what it saves.
Standard library only; adapters for LangChain and CrewAI are optional extras.

```sh
pip install toolrouter                   # client
pip install "toolrouter[langchain]"      # + LangChain adapter
pip install "toolrouter[crewai]"         # + CrewAI adapter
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

## LangChain

```python
from toolrouter.langchain import create_tool_router

tools, router = create_tool_router(my_tools)   # route_task + find_tools in place of my_tools
agent = create_agent("openai:gpt-5", tools)    # langchain.agents.create_agent
...
print(router.stats())                          # SavingsTally(routes=3, tokens_saved=..., cost_saved_usd=...)
```

## CrewAI

```python
from toolrouter.crewai import router_tool

agent = Agent(role="Assistant", goal="...", backstory="...", tools=[router_tool(my_tools)])
```

Options on both: `execute="all" | "reads" | "none"` (default `all`; `reads` returns writes as "not run, ask
the user to confirm"), `kinds={"send_email": "write"}`, `k`, `api_key`, `base_url`, `frontier_reads`,
`input_usd_per_mtok`. Requests carry `X-ToolRouter-Client: python/<version>` (`langchain/…`, `crewai/…`
from the adapters).

## What you save

Tools you route are tool definitions the model no longer carries in its prompt or reads on each step
of a tool turn. The adapters measure them (about 4 characters per token), send that as the baseline
with each route, and the router reports tokens saved and cost saved (est.). `agent` hand-backs count
zero. Method: https://toolrouter.tinyhumans.ai/docs/Savings. More integrations:
https://toolrouter.tinyhumans.ai/docs/Integrations.

## Develop

```sh
python3 -m unittest discover -s tests     # no network; LangChain and CrewAI tests skip if not installed
pip install -e ".[test,langchain,crewai]" && pytest
```
