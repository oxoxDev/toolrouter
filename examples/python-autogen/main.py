"""AutoGen (AgentChat) + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[autogen]"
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

import asyncio

from autogen_agentchat.agents import AssistantAgent
from autogen_ext.models.openai import OpenAIChatCompletionClient
from toolrouter.autogen import create_tool_router


def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


tools, router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
client = OpenAIChatCompletionClient(
    model=MODEL, base_url=BASE_URL,
    model_info={"vision": False, "function_calling": True, "json_output": False, "family": "unknown",
                "structured_output": False})
agent = AssistantAgent("assistant", model_client=client, tools=tools, reflect_on_tool_use=True, max_tool_iterations=4)
result = asyncio.run(agent.run(task=TASK))
print(result.messages[-1].content)
print("savings (est.):", router.stats())
