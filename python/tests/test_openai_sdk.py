import pytest

pytest.importorskip("openai")
from openai import OpenAI  # noqa: E402

from chat_mock import ChatMock  # noqa: E402
from fakes import FakeTransport  # noqa: E402
from toolrouter.openai import create_tool_router  # noqa: E402
import world  # noqa: E402


def _router():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    return t, create_tool_router(world.TOOLS, kinds=world.KINDS, api_key="trk_x", base_url="http://r.test/v1",
                                 transport=t)


def test_definitions_and_handle():
    t, r = _router()
    assert [x["function"]["name"] for x in r.tools] == ["route_task", "find_tools"]
    assert [x["name"] for x in r.responses_tools] == ["route_task", "find_tools"]
    assert r.handle("route_task", '{"task": "weather in Paris?"}') == "It is 18C and sunny in Paris."
    assert r.handle("nope", "{}").startswith("Unknown tool")
    assert r.handle("route_task", "{bad").startswith("Invalid JSON")
    assert world.CALLS == ["get_weather"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("openai-sdk/")
    assert len(sess["body"]["tools"]) == 14
    assert r.stats().routes == 1


def test_real_sdk_chat_loop():
    t, r = _router()
    mock = ChatMock()
    client = OpenAI(api_key="x", base_url="http://llm.test/v1", http_client=mock.client())
    out = r.run_chat(client, "gpt-4o-mini", [{"role": "user", "content": "weather in Paris?"}])
    assert out == "Result: It is 18C and sunny in Paris."
    assert world.CALLS == ["get_weather"]
    assert mock.tool_names() == ["route_task", "find_tools"]  # 14 tools hidden from the model
