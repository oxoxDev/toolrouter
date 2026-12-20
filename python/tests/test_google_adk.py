import asyncio

import pytest

pytest.importorskip("google.adk")
from google.adk.agents import LlmAgent  # noqa: E402
from google.adk.models.base_llm import BaseLlm  # noqa: E402
from google.adk.models.llm_response import LlmResponse  # noqa: E402
from google.adk.runners import InMemoryRunner  # noqa: E402
from google.adk.tools import FunctionTool  # noqa: E402
from google.genai import types  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.google_adk import create_tool_router  # noqa: E402
import world  # noqa: E402

SEEN = []


class FakeLlm(BaseLlm):
    model: str = "fake"

    async def generate_content_async(self, llm_request, stream=False):
        SEEN.append(sorted(llm_request.tools_dict))
        last = llm_request.contents[-1].parts[0]
        if last.function_response:
            text = f"Result: {last.function_response.response}"
            yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))
        else:
            yield LlmResponse(content=types.Content(role="model", parts=[types.Part(
                function_call=types.FunctionCall(name="route_task", args={"task": "weather in Paris?"}))]))


def test_llm_agent_routes_and_runs_real_tool():
    world.CALLS.clear()
    SEEN.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    tools, ts = create_tool_router([FunctionTool(world.get_weather), world.send_email], kinds=world.KINDS,
                                   api_key="trk_x", base_url="http://r.test/v1", transport=t)
    assert [x.name for x in tools] == ["route_task", "find_tools"]
    agent = LlmAgent(name="a", model=FakeLlm(), instruction="x", tools=tools)
    runner = InMemoryRunner(agent=agent, app_name="t")

    async def go():
        s = await runner.session_service.create_session(app_name="t", user_id="u")
        out = []
        async for ev in runner.run_async(user_id="u", session_id=s.id,
                                         new_message=types.Content(role="user", parts=[types.Part(text="weather in Paris?")])):
            out.append(ev)
        return out

    events = asyncio.run(go())
    final = [e for e in events if e.is_final_response()][-1].content.parts[0].text
    assert "18C and sunny in Paris" in final
    assert world.CALLS == ["get_weather"]
    assert SEEN[0] == ["find_tools", "route_task"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("google-adk/")
    assert "city" in [x for x in sess["body"]["tools"] if x["name"] == "get_weather"][0]["parameters"]["properties"]
    assert ts.stats().routes == 1
