import json

import pytest

pytest.importorskip("anthropic")
httpx = pytest.importorskip("httpx2")  # the anthropic SDK 2.x runs on httpx2
from anthropic import Anthropic  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.anthropic import create_tool_router  # noqa: E402
import world  # noqa: E402


def test_real_sdk_tool_use_loop():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    r = create_tool_router(world.TOOLS, kinds=world.KINDS, api_key="trk_x", base_url="http://r.test/v1", transport=t)
    assert [x["name"] for x in r.tools] == ["route_task", "find_tools"]
    seen = []

    def handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content)
        seen.append(body)
        last = body["messages"][-1]
        base = {"id": "m", "type": "message", "role": "assistant", "model": "claude", "stop_sequence": None,
                "usage": {"input_tokens": 1, "output_tokens": 1}}
        if last["role"] == "user" and isinstance(last["content"], list):
            text = f"Result: {last['content'][0]['content']}"
            return httpx.Response(200, json={**base, "stop_reason": "end_turn", "content": [{"type": "text", "text": text}]})
        return httpx.Response(200, json={**base, "stop_reason": "tool_use", "content": [
            {"type": "tool_use", "id": "tu1", "name": "route_task", "input": {"task": "weather in Paris?"}}]})

    client = Anthropic(api_key="x", base_url="http://llm.test", http_client=httpx.Client(transport=httpx.MockTransport(handler)))
    out = r.run(client, "claude-haiku-4-5", [{"role": "user", "content": "weather in Paris?"}])
    assert out == "Result: It is 18C and sunny in Paris."
    assert world.CALLS == ["get_weather"]
    assert [x["name"] for x in seen[0]["tools"]] == ["route_task", "find_tools"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("anthropic-sdk/")
