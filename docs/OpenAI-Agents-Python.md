# OpenAI Agents SDK (Python)

Give a OpenAI Agents SDK (Python) agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your Agent(tools=[...]) list, sent to the model on every turn.

## Install

```sh
pip install "tinyhumansai-toolrouter[openai-agents]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from agents import Agent, Runner, function_tool
from toolrouter.openai_agents import create_tool_router

@function_tool
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task + find_tools
tools, router = create_tool_router([get_weather])
agent = Agent(name="Assistant", instructions="Use your tools.", tools=tools)

result = Runner.run_sync(agent, "What's the weather in Paris?")
print(result.final_output)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.openai_agents`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

`FunctionTool`s (from `@function_tool`) and plain functions are accepted as the tools to hide. Async tools are awaited.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: openai-agents/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-openai-agents`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-openai-agents).
Back to [[Integrations]].
