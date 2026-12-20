# DSPy

Give a DSPy agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. The tool list in your dspy.ReAct signature and trajectory prompt.

## Install

```sh
pip install "tinyhumansai-toolrouter[dspy]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
import dspy
from toolrouter.dspy import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; ReAct sees only route_task + find_tools
tools, router = create_tool_router([dspy.Tool(get_weather)])
dspy.configure(lm=dspy.LM("openai/gpt-4o-mini"))
react = dspy.ReAct("question -> answer", tools=tools)

print(react(question="What's the weather in Paris?").answer)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.dspy`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

Tested with the `ReAct` module of DSPy 3.5 (tool calls through `dspy.ToolCalls`). DSPy is optional for ToolRouter: it fits where you already use `dspy.ReAct`.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: dspy/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-dspy`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-dspy).
Back to [[Integrations]].
