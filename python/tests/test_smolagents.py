import json

import pytest

pytest.importorskip("smolagents")
from smolagents import Tool, ToolCallingAgent  # noqa: E402
from smolagents.models import ChatMessage, ChatMessageToolCall, ChatMessageToolCallFunction, Model  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.smolagents import create_tool_router  # noqa: E402
import world  # noqa: E402

SEEN = []


class FakeModel(Model):
    def generate(self, messages, stop_sequences=None, response_format=None, tools_to_call_from=None, **kw):
        SEEN.append([t.name for t in tools_to_call_from or []])
        if len(SEEN) == 1:
            call = ChatMessageToolCall(id="c1", type="function", function=ChatMessageToolCallFunction(
                name="route_task", arguments={"task": "weather in Paris?"}))
        else:
            call = ChatMessageToolCall(id="c2", type="function", function=ChatMessageToolCallFunction(
                name="final_answer", arguments={"answer": "sunny in Paris"}))
        return ChatMessage(role="assistant", content="", tool_calls=[call])


class Weather(Tool):
    name = "get_weather"
    description = "Get the current weather for a city."
    inputs = {"city": {"type": "string", "description": "City name"}}
    output_type = "string"

    def forward(self, city: str) -> str:
        return world.get_weather(city)


def test_tool_calling_agent_routes_and_runs_real_tool():
    world.CALLS.clear()
    SEEN.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    tools, ts = create_tool_router([Weather(), world.send_email], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    agent = ToolCallingAgent(tools=tools, model=FakeModel(), add_base_tools=False, verbosity_level=-1)
    out = agent.run("weather in Paris?")
    assert out == "sunny in Paris"
    assert world.CALLS == ["get_weather"]
    assert set(SEEN[0]) == {"route_task", "find_tools", "final_answer"}
    obs = json.dumps([str(s) for s in agent.memory.steps])
    assert "18C and sunny in Paris" in obs  # the real tool's result reached the agent's memory
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("smolagents/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert ts.stats().routes == 1
