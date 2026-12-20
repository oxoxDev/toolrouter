import pytest

pytest.importorskip("dspy")
import dspy  # noqa: E402
from dspy.utils import DummyLM  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.dspy import create_tool_router  # noqa: E402
import world  # noqa: E402


def test_react_routes_and_runs_real_tool():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    tools, ts = create_tool_router([dspy.Tool(world.get_weather), world.send_email], kinds=world.KINDS,
                                   api_key="trk_x", base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    lm = DummyLM([
        {"next_thought": "route it", "tool_calls": {"tool_calls": [{"name": "route_task", "args": {"task": "weather in Paris?"}}]}},
        {"next_thought": "done", "tool_calls": {"tool_calls": [{"name": "submit", "args": {"answer": "sunny in Paris"}}]}},
    ])
    with dspy.context(lm=lm):
        react = dspy.ReAct("question -> answer", tools=tools)
        pred = react(question="weather in Paris?")
    assert pred.answer == "sunny in Paris"
    assert world.CALLS == ["get_weather"]
    assert "18C and sunny in Paris" in str(pred.history)
    assert "get_weather" not in {k for k in react.tools}
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("dspy/")
    assert "city" in [x for x in sess["body"]["tools"] if x["name"] == "get_weather"][0]["parameters"]["properties"]
    assert ts.stats().routes == 1
