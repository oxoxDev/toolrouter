"""LangChain and LangGraph (Python) + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[langchain]" langchain-openai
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

from langchain.agents import create_agent
from langchain_core.tools import tool
from langchain_openai import ChatOpenAI
from toolrouter.langchain import create_tool_router


@tool
def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


@tool
def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


tools, router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
agent = create_agent(ChatOpenAI(model=MODEL, base_url=BASE_URL), tools)
out = agent.invoke({"messages": [("user", TASK)]})
print(out["messages"][-1].content)
print("savings (est.):", router.stats())
