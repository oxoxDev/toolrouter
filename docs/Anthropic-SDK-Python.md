# Anthropic Python SDK

Give a Anthropic Python SDK agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. The tools=[...] array you send with every Messages request.

## Install

```sh
pip install "tinyhumansai-toolrouter[anthropic]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
import anthropic
from toolrouter.anthropic import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools (plain functions, or {name, description, parameters, run} dicts)
router = create_tool_router([get_weather])
client = anthropic.Anthropic()

# router.tools is [route_task, find_tools] in Messages API format; run() is the tool-use loop
print(router.run(client, "claude-haiku-4-5", [{"role": "user", "content": "What's the weather in Paris?"}]))
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.anthropic`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

`router.tools` is the two tool definitions in Messages API format, `router.run_tool_uses(resp.content)` runs the `tool_use` blocks the model returned and gives the `tool_result` blocks to send back, and `router.run(client, model, messages)` is that whole loop.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: anthropic-sdk/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-anthropic`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-anthropic).
Back to [[Integrations]].
