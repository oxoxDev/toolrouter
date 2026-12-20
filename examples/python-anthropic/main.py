"""Anthropic Python SDK + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[anthropic]"
    export TOOLROUTER_API_KEY=trk_...    # https://toolrouter.tinyhumans.ai/dashboard
    export ANTHROPIC_API_KEY=...
    python main.py ["your task"]

Optional: MODEL (the Claude model id).
"""
import os
import sys

MODEL = os.environ.get("MODEL", "gpt-4o-mini")
BASE_URL = os.environ.get("OPENAI_BASE_URL") or None
ANTHROPIC_MODEL = os.environ.get("MODEL", "claude-haiku-4-5")
TASK = " ".join(sys.argv[1:]) or "What's the weather in Paris?"

import anthropic
from toolrouter.anthropic import create_tool_router


def get_weather(city: str) -> str:
    """Current weather for a city."""
    return f"18C and sunny in {city}"


def send_email(to: str, subject: str, body: str) -> str:
    """Send an email."""
    return f"Email sent to {to}."


router = create_tool_router([get_weather, send_email], kinds={"send_email": "write"})
client = anthropic.Anthropic()  # ANTHROPIC_API_KEY

# The loop, spelled out (router.run(...) does exactly this):
messages = [{"role": "user", "content": TASK}]
while True:
    resp = client.messages.create(model=ANTHROPIC_MODEL, max_tokens=1024, tools=router.tools, messages=messages)
    results = router.run_tool_uses(resp.content)  # runs route_task / find_tools, returns tool_result blocks
    if not results:
        print("".join(b.text for b in resp.content if b.type == "text"))
        break
    messages += [{"role": "assistant", "content": resp.content}, {"role": "user", "content": results}]
print("savings (est.):", router.stats())
