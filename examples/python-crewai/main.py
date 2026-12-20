"""CrewAI + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[crewai]"
    export TOOLROUTER_API_KEY=trk_...    # https://toolrouter.tinyhumans.ai/dashboard
    export OPENAI_API_KEY=...
    python main.py ["your task"]

Optional: OPENAI_BASE_URL (any OpenAI-compatible endpoint, e.g. https://openrouter.ai/api/v1) and MODEL.
"""
import os
import sys

MODEL = os.environ.get("MODEL", "gpt-4o-mini")
BASE_URL = os.environ.get("OPENAI_BASE_URL") or None
TASK = " ".join(sys.argv[1:]) or "What's the weather in Paris?"

from crewai import LLM, Agent, Crew, Task
from crewai.tools import tool
from toolrouter.crewai import create_tool_router


@tool("get_weather")
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


@tool("send_email")
def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


route_task, router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
llm = LLM(model=f"openai/{MODEL}", base_url=BASE_URL)
agent = Agent(role="Assistant", goal="Answer using tools", backstory="Helpful.", tools=[route_task], llm=llm)
task = Task(description=TASK, expected_output="One sentence.", agent=agent)
print(Crew(agents=[agent], tasks=[task]).kickoff())
print("savings (est.):", router.stats())
