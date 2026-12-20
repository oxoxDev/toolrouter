import pytest

pytest.importorskip("pydantic_ai")
from pydantic_ai import Agent, Tool  # noqa: E402
from pydantic_ai.messages import ModelResponse, TextPart, ToolCallPart, ToolReturnPart  # noqa: E402
from pydantic_ai.models.function import FunctionModel  # noqa: E402
from pydantic_ai.models.test import TestModel  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.pydantic_ai import create_tool_router  # noqa: E402
import world  # noqa: E402


def _make(**kw):
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    toolset, ts = create_tool_router([Tool(world.get_weather), world.send_email], kinds=world.KINDS, api_key="trk_x",
                                     base_url="http://r.test/v1", transport=t, **kw)
    return t, toolset, ts


def test_function_model_loop_runs_real_tool():
    t, toolset, ts = _make()
    seen = []

    def model(messages, info):
        seen.append([x.name for x in info.function_tools])
        last = messages[-1].parts[-1]
        if isinstance(last, ToolReturnPart):
            return ModelResponse(parts=[TextPart(f"Result: {last.content}")])
        return ModelResponse(parts=[ToolCallPart("route_task", {"task": "weather in Paris?"})])

    r = Agent(FunctionModel(model), toolsets=[toolset]).run_sync("weather in Paris?")
    assert r.output == "Result: It is 18C and sunny in Paris."
    assert world.CALLS == ["get_weather"]
    assert seen[0] == ["route_task", "find_tools"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("pydantic-ai/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert ts.stats().routes == 1


def test_test_model_calls_route_task():
    t, toolset, ts = _make()
    Agent(TestModel(call_tools=["route_task"]), toolsets=[toolset]).run_sync("go")
    assert world.CALLS == ["get_weather"]
