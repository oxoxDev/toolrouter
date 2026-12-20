import asyncio
import json

import pytest

pytest.importorskip("agents")
from agents import Agent, Runner, function_tool  # noqa: E402
from agents.items import ModelResponse  # noqa: E402
from agents.models.interface import Model  # noqa: E402
from agents.usage import Usage  # noqa: E402
from openai.types.responses import ResponseFunctionToolCall, ResponseOutputMessage, ResponseOutputText  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.openai_agents import create_tool_router  # noqa: E402
import world  # noqa: E402


class FakeModel(Model):
    """Step 1: call route_task. Step 2: answer with the tool result."""

    def __init__(self):
        self.seen_tools = []
        self.n = 0

    async def get_response(self, system_instructions, input, model_settings, tools, output_schema, handoffs, tracing,
                           *, previous_response_id=None, conversation_id=None, prompt=None):
        self.n += 1
        self.seen_tools.append([t.name for t in tools])
        if self.n == 1:
            out = [ResponseFunctionToolCall(type="function_call", call_id="c1", name="route_task",
                                            arguments=json.dumps({"task": "weather in Paris?"}))]
        else:
            last = [i for i in input if isinstance(i, dict) and i.get("type") == "function_call_output"][-1]
            out = [ResponseOutputMessage(id="m", type="message", role="assistant", status="completed",
                                         content=[ResponseOutputText(type="output_text", text=f"Result: {last['output']}",
                                                                     annotations=[])])]
        return ModelResponse(output=out, usage=Usage(), response_id=None)

    def stream_response(self, *a, **k):
        raise NotImplementedError


def test_agent_loop_routes_and_runs_real_tool():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION, savings=None)

    @function_tool
    async def get_weather(city: str) -> str:
        """Get the current weather for a city."""
        world.CALLS.append("get_weather")
        return f"sunny in {city}"

    tools, ts = create_tool_router([get_weather, world.send_email], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    model = FakeModel()
    res = asyncio.run(Runner.run(Agent(name="a", instructions="x", model=model, tools=tools), "weather in Paris?"))
    assert "sunny in Paris" in res.final_output
    assert world.CALLS == ["get_weather"]
    assert model.seen_tools[0] == ["route_task", "find_tools"]  # the model never sees the hidden tools
    created = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert created["headers"]["X-ToolRouter-Client"].startswith("openai-agents/")
    assert {x["name"] for x in created["body"]["tools"]} == {"get_weather", "send_email"}
    route = [c for c in t.calls if c["path"].endswith("/route")][0]["body"]
    assert route["baseline"]["context_tokens"] > 0 and route["baseline"]["client"] == "openai-agents"
    assert ts.stats().routes == 1 and ts.stats().tokens_saved >= 0
