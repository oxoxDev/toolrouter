"""OpenAI Python SDK + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[openai]"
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

from openai import OpenAI
from toolrouter.openai import create_tool_router


def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
client = OpenAI(base_url=BASE_URL)

# The loop, spelled out (router.run_chat(...) does exactly this):
messages = [{"role": "user", "content": TASK}]
while True:
    msg = client.chat.completions.create(model=MODEL, messages=messages, tools=router.tools).choices[0].message
    if not msg.tool_calls:
        print(msg.content)
        break
    messages.append(msg)
    messages += router.run_tool_calls(msg.tool_calls)  # role: tool messages
print("savings (est.):", router.stats())
