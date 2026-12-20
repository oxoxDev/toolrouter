# smolagents

Give a smolagents agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your agent's tool descriptions, in every step's system prompt.

## Install

```sh
pip install "tinyhumansai-toolrouter[smolagents]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from smolagents import OpenAIServerModel, Tool, ToolCallingAgent
from toolrouter.smolagents import create_tool_router

class GetWeather(Tool):
    name = "get_weather"
    description = "Current weather for a city."
    inputs = {"city": {"type": "string", "description": "City name"}}
    output_type = "string"

    def forward(self, city: str) -> str:
        return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task + find_tools
tools, router = create_tool_router([GetWeather()])
agent = ToolCallingAgent(tools=tools, model=OpenAIServerModel("gpt-4o-mini"))
print(agent.run("What's the weather in Paris?"))
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.smolagents`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

Works with `ToolCallingAgent` and `CodeAgent`. Tools made with the `@tool` decorator are accepted too (they are `Tool` instances).

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: smolagents/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-smolagents`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-smolagents).
Back to [[Integrations]].
