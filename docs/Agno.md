# Agno

Give a Agno agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your Agent(tools=[...]) function definitions, sent with every model call.

## Install

```sh
pip install "tinyhumansai-toolrouter[agno]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from agno.agent import Agent
from agno.models.openai import OpenAIChat
from agno.tools import tool
from toolrouter.agno import create_tool_router

@tool
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools (or Toolkits); the agent sees only route_task + find_tools
tools, router = create_tool_router([get_weather])
agent = Agent(model=OpenAIChat(id="gpt-4o-mini"), tools=tools)

print(agent.run("What's the weather in Paris?").content)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.agno`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

`create_tool_router` accepts Agno `Function`s (from `@tool`), whole `Toolkit`s (every function in them is hidden and routed) and plain functions.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: agno/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-agno`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-agno).
Back to [[Integrations]].
