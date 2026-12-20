import pytest

pytest.importorskip("langchain_core")
from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel  # noqa: E402
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage  # noqa: E402
from langchain_core.tools import tool  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.langchain import create_tool_router  # noqa: E402
import world  # noqa: E402


class ToolFake(FakeMessagesListChatModel):
    """FakeMessagesListChatModel that accepts bind_tools and records which tools it was offered."""

    bound: list = []

    def bind_tools(self, tools, **kw):
        type(self).bound = [getattr(t, "name", None) or t["function"]["name"] for t in tools]
        return self


def _script():
    return [AIMessage(content="", tool_calls=[{"name": "route_task", "args": {"task": "weather in Paris?"}, "id": "c1"}]),
            AIMessage(content="It is 18C and sunny in Paris.")]


def _setup():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION, shortlist=[{"name": "get_weather", "description": "Current weather."}])

    @tool
    def get_weather(city: str) -> str:
        """Get the current weather for a city."""
        return world.get_weather(city)

    tools, ts = create_tool_router([get_weather, tool(world.send_email)], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    return t, tools, ts


def _check(t, ts, messages):
    assert world.CALLS == ["get_weather"]
    tm = [m for m in messages if isinstance(m, ToolMessage)][0]
    assert tm.content == "It is 18C and sunny in Paris." and tm.name == "route_task"
    assert ToolFake.bound == ["route_task", "find_tools"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("langchain/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert "city" in [x for x in sess["body"]["tools"] if x["name"] == "get_weather"][0]["parameters"]["properties"]
    route = [c for c in t.calls if c["path"].endswith("/route")][0]["body"]
    assert route["baseline"]["client"] == "langchain" and route["baseline"]["context_tokens"] > 0
    assert ts.stats().routes == 1


def test_tools_direct():
    t, tools, ts = _setup()
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    assert tools[0].invoke({"task": "weather in Rome"}).startswith("It is 18C")
    assert tools[1].invoke({"query": "weather"}) == "get_weather: Current weather."


def test_langchain_create_agent():
    agents = pytest.importorskip("langchain.agents")
    t, tools, ts = _setup()
    agent = agents.create_agent(ToolFake(responses=_script()), tools)
    out = agent.invoke({"messages": [HumanMessage("weather in Paris?")]})
    assert out["messages"][-1].content == "It is 18C and sunny in Paris."
    _check(t, ts, out["messages"])


def test_langgraph_create_react_agent():
    prebuilt = pytest.importorskip("langgraph.prebuilt")
    t, tools, ts = _setup()
    agent = prebuilt.create_react_agent(ToolFake(responses=_script()), tools)
    out = agent.invoke({"messages": [HumanMessage("weather in Paris?")]})
    assert out["messages"][-1].content == "It is 18C and sunny in Paris."
    _check(t, ts, out["messages"])
