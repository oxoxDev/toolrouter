# OpenAI Python SDK

Give a OpenAI Python SDK agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. The tools=[...] array you send with every Chat Completions or Responses request.

## Install

```sh
pip install "tinyhumansai-toolrouter[openai]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from openai import OpenAI
from toolrouter.openai import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools (plain functions, or {name, description, parameters, run} dicts)
router = create_tool_router([get_weather])
client = OpenAI()

# router.tools is [route_task, find_tools] in function-calling format; run_chat() is the tool loop
msgs = [{"role": "user", "content": "What's the weather in Paris?"}]
print(router.run_chat(client, "gpt-4o-mini", msgs))
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.openai`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

For the Responses API use `router.responses_tools`, `router.run_response_calls(resp.output)` or `router.run_responses(client, model, input)`.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: openai-sdk/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-openai`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-openai).
Back to [[Integrations]].
