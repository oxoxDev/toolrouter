# LangChain and LangGraph (Python)

Give a LangChain and LangGraph (Python) agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your LangChain tool list in the agent's prompt, read on every step.

## Install

```sh
pip install "tinyhumansai-toolrouter[langchain]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from langchain.agents import create_agent
from langchain_core.tools import tool
from toolrouter.langchain import create_tool_router

@tool
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the model sees only route_task + find_tools
tools, router = create_tool_router([get_weather])
agent = create_agent("openai:gpt-4o-mini", tools)

out = agent.invoke({"messages": [("user", "What's the weather in Paris?")]})
print(out["messages"][-1].content)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.langchain`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

## LangGraph

`create_tool_router` returns ordinary LangChain tools, so a LangGraph prebuilt agent takes them as is:

```python
from langgraph.prebuilt import create_react_agent

agent = create_react_agent(llm, tools)
```

Both `langchain.agents.create_agent` and `langgraph.prebuilt.create_react_agent` are tested.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: langchain/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-langchain`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-langchain).
Back to [[Integrations]].
