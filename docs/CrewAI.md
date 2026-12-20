# CrewAI

Give a CrewAI agent one small router tool instead of its whole tool list. The model sees `route_task`; ToolRouter picks
the tool for the task and fills its arguments, and the adapter runs your own tool and returns the result. Your CrewAI agent's tool list, described in every task prompt.

## Install

```sh
pip install "tinyhumansai-toolrouter[crewai]"
export TOOLROUTER_API_KEY=trk_...      # from the dashboard
```

## Use

```python
from crewai import Agent, Crew, Task
from crewai.tools import tool
from toolrouter.crewai import create_tool_router

@tool("get_weather")
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"

# ... plus the rest of your tools; the agent sees only route_task
route_task, router = create_tool_router([get_weather])
agent = Agent(role="Assistant", goal="Answer using tools", backstory="Helpful.",
              tools=[route_task], llm="gpt-4o-mini")
task = Task(description="What's the weather in Paris?", expected_output="One sentence.", agent=agent)
print(Crew(agents=[agent], tasks=[task]).kickoff())
print(router.stats())  # tokens_saved, cost_saved_usd (est.)
```

`create_tool_router` (in `toolrouter.crewai`) takes your tools and returns the router tools for your
agent plus a toolset whose `.stats()` is the savings tally. Options: `execute="all" | "reads" | "none"` (with
`reads`, writes come back as "not run, ask the user to confirm"), `kinds={"send_email": "write"}`, `k`,
`api_key`, `base_url`, `frontier_reads`, `input_usd_per_mtok`.

CrewAI gets a single tool, `route_task` (no `find_tools`): its ReAct prompt is the part that grows with the tool list.

## Savings

The adapter measures the definitions it hides (about 4 characters per token), sends them as the route
request's `baseline`, and sends `X-ToolRouter-Client: crewai/<version>` so the dashboard's Analytics page
shows this framework's share. Figures are estimates; see [[Savings]]. The saving is the tool definitions the model no longer reads minus the router tools that replace them, so it grows with the size of your tool list: two tools save nothing, a few dozen save thousands of tokens per step.

Runnable example: [`examples/python-crewai`](https://github.com/tinyhumansai/toolrouter/tree/main/examples/python-crewai).
Back to [[Integrations]].
