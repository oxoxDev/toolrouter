"""Pydantic AI + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[pydantic-ai]"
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

from pydantic_ai import Agent
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider
from toolrouter.pydantic_ai import create_tool_router


def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


toolset, router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
model = OpenAIChatModel(MODEL, provider=OpenAIProvider(base_url=BASE_URL))
print(Agent(model, toolsets=[toolset]).run_sync(TASK).output)
print("savings (est.):", router.stats())
