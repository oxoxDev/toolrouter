import asyncio

import pytest

pytest.importorskip("autogen_agentchat")
from autogen_agentchat.agents import AssistantAgent  # noqa: E402
from autogen_core import FunctionCall
from autogen_core.models import CreateResult, RequestUsage  # noqa: E402
from autogen_core.tools import FunctionTool  # noqa: E402
from autogen_ext.models.replay import ReplayChatCompletionClient  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.autogen import create_tool_router  # noqa: E402
import world  # noqa: E402


def test_assistant_agent_routes_and_runs_real_tool():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    weather = FunctionTool(world.get_weather, "Get the current weather for a city.")
    tools, ts = create_tool_router([weather, world.send_email], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    client = ReplayChatCompletionClient([
        CreateResult(finish_reason="function_calls", usage=RequestUsage(prompt_tokens=0, completion_tokens=0),
                     cached=False, content=[FunctionCall(id="c1", name="route_task",
                                                         arguments='{"task": "weather in Paris?"}')]),
        "It is 18C and sunny in Paris.",
    ], model_info={"vision": False, "function_calling": True, "json_output": False, "family": "unknown",
                   "structured_output": False})
    agent = AssistantAgent("a", model_client=client, tools=tools, reflect_on_tool_use=True)
    res = asyncio.run(agent.run(task="weather in Paris?"))
    types = [type(m).__name__ for m in res.messages]
    assert "ToolCallExecutionEvent" in types
    exec_ev = [m for m in res.messages if type(m).__name__ == "ToolCallExecutionEvent"][0]
    assert "18C and sunny in Paris" in exec_ev.content[0].content
    assert world.CALLS == ["get_weather"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("autogen/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert ts.stats().routes == 1
