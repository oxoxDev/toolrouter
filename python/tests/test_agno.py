import pytest

pytest.importorskip("agno")
from agno.agent import Agent  # noqa: E402
from agno.models.openai import OpenAIChat  # noqa: E402
from agno.tools import tool  # noqa: E402

from chat_mock import ChatMock  # noqa: E402
from fakes import FakeTransport  # noqa: E402
from toolrouter.agno import create_tool_router  # noqa: E402
import world  # noqa: E402


def test_agent_routes_and_runs_real_tool():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)

    @tool
    def get_weather(city: str) -> str:
        """Get the current weather for a city."""
        return world.get_weather(city)

    tools, ts = create_tool_router([get_weather, world.send_email], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    mock = ChatMock()
    model = OpenAIChat(id="gpt-4o-mini", api_key="x", http_client=mock.client(), async_client=None)
    out = Agent(model=model, tools=tools).run("weather in Paris?")
    assert "18C and sunny in Paris" in out.content
    assert world.CALLS == ["get_weather"]
    assert sorted(mock.tool_names()) == ["find_tools", "route_task"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("agno/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert "city" in [x for x in sess["body"]["tools"] if x["name"] == "get_weather"][0]["parameters"]["properties"]
    assert ts.stats().routes == 1
