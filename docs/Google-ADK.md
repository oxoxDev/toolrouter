# Google ADK

Give a Google ADK agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your LlmAgent tools list, declared to the model on every call.

## Install

```sh
pip install "tinyhumansai-toolrouter[google-adk]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from google.adk.agents import LlmAgent
from google.adk.runners import InMemoryRunner
from toolrouter.google_adk import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task + find_tools
tools, router = create_tool_router([get_weather])
agent = LlmAgent(name="assistant", model="gemini-2.0-flash", instruction="Use your tools.", tools=tools)
runner = InMemoryRunner(agent=agent, app_name="demo")
# run it as usual with runner.run_async(...); see examples/python-google-adk for the full loop
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.google_adk`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

A tool that takes `tool_context` cannot be hidden: routed tools run outside an ADK invocation. Give the router a plain function instead.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: google-adk/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-google-adk`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-google-adk).
Back to [[Integrations]].
