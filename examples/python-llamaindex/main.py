"""LlamaIndex + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[llamaindex]" llama-index-llms-openai-like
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

from llama_index.core.agent.workflow import FunctionAgent
from llama_index.core.tools import FunctionTool
from llama_index.llms.openai_like import OpenAILike
from toolrouter.llamaindex import create_tool_router


def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


tools, router = create_tool_router(
    [FunctionTool.from_defaults(fn=get_weather), FunctionTool.from_defaults(fn=send_email)],
    kinds={"send_email": "write"})
llm = OpenAILike(model=MODEL, api_base=BASE_URL, api_key=os.environ["OPENAI_API_KEY"], is_chat_model=True,
                 is_function_calling_model=True)
agent = FunctionAgent(tools=tools, llm=llm)


async def main():
    print(await agent.run(TASK))


asyncio.run(main())
print("savings (est.):", router.stats())
