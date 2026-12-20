"""smolagents + ToolRouter: the model sees `route_task` (and `find_tools`) instead of every tool.

    pip install "tinyhumansai-toolrouter[smolagents]"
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

from smolagents import OpenAIServerModel, Tool, ToolCallingAgent
from toolrouter.smolagents import create_tool_router


class GetWeather(Tool):
    name = "get_weather"
    description = "Current weather for a city."
    inputs = {"city": {"type": "string", "description": "City name"}}
    output_type = "string"

    def forward(self, city: str) -> str:
        return f"18C and sunny in {city}"


class SendEmail(Tool):
    name = "send_email"
    description = "Send an email."
    inputs = {"to": {"type": "string", "description": "Recipient"},
              "subject": {"type": "string", "description": "Subject"},
              "body": {"type": "string", "description": "Body"}}
    output_type = "string"

    def forward(self, to: str, subject: str, body: str) -> str:
        return f"Email sent to {to}."


tools, router = create_tool_router([GetWeather(), SendEmail()], kinds={"send_email": "write"})
model = OpenAIServerModel(model_id=MODEL, api_base=BASE_URL, api_key=os.environ["OPENAI_API_KEY"])
agent = ToolCallingAgent(tools=tools, model=model, add_base_tools=False)
print(agent.run(TASK))
print("savings (est.):", router.stats())
