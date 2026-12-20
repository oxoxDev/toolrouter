# AutoGen (AgentChat)

Give a AutoGen (AgentChat) agent one small router tool instead of its whole tool list. The model sees `route_task` and `find_tools`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your AssistantAgent(tools=[...]) schemas, sent on every model call.

## Install

```sh
pip install "tinyhumansai-toolrouter[autogen]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
import asyncio
from autogen_agentchat.agents import AssistantAgent
from autogen_ext.models.openai import OpenAIChatCompletionClient
from toolrouter.autogen import create_tool_router

def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task + find_tools
tools, router = create_tool_router([get_weather])
agent = AssistantAgent("assistant", model_client=OpenAIChatCompletionClient(model="gpt-4o-mini"),
                       tools=tools, reflect_on_tool_use=True, max_tool_iterations=4)

result = asyncio.run(agent.run(task="What's the weather in Paris?"))
print(result.messages[-1].content)
print(router.stats())  # routes, tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.autogen`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

Set `max_tool_iterations` above 1 (4 is plenty). The model may call `find_tools` before `route_task`, and with the default of one iteration `AssistantAgent` stops after the first tool call.

This adapter is for `autogen-agentchat` 0.4+. AG2 (the `ag2` fork, `import autogen` with `ConversableAgent`) is not covered.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: autogen/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-autogen`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-autogen).
Back to [[Integrations]].
