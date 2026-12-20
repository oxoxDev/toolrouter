# Pydantic AI

Give a Pydantic AI agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your Agent's tool and toolset definitions, sent with every model request.

## Install

```sh
pip install "tinyhumansai-toolrouter[pydantic-ai]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from pydantic_ai import Agent
from toolrouter.pydantic_ai import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task + find_tools
toolset, router = create_tool_router([get_weather])
agent = Agent("openai:gpt-4o-mini", toolsets=[toolset])

result = agent.run_sync("What's the weather in Paris?")
print(result.output)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.pydantic_ai`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

`create_tool_router` takes `Tool` objects or plain functions. A tool that takes a `RunContext` cannot be hidden, because routed tools run outside the agent run: give it a plain function.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: pydantic-ai/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-pydantic-ai`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-pydantic-ai).
Back to [[Integrations]].
