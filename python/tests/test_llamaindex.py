import asyncio

import pytest

pytest.importorskip("llama_index.core")
from llama_index.core.agent.workflow import FunctionAgent  # noqa: E402
from llama_index.core.base.llms.types import ChatMessage, ChatResponse, LLMMetadata, MessageRole  # noqa: E402
from llama_index.core.llms.function_calling import FunctionCallingLLM  # noqa: E402
from llama_index.core.llms import CompletionResponse  # noqa: E402
from llama_index.core.tools import FunctionTool, ToolSelection  # noqa: E402

from fakes import FakeTransport  # noqa: E402
from toolrouter.llamaindex import create_tool_router  # noqa: E402
import world  # noqa: E402


SEEN: list = []


class FakeLLM(FunctionCallingLLM):
    """Step 1: call route_task. Step 2: answer with the tool result."""

    @property
    def metadata(self):
        return LLMMetadata(is_function_calling_model=True)

    def _prepare_chat_with_tools(self, tools, user_msg=None, chat_history=None, **kw):
        return {"messages": chat_history or []}

    def _reply(self, chat_history, tools):
        SEEN.append([t.metadata.name for t in tools])
        last = chat_history[-1]
        if last.role == MessageRole.TOOL:
            return ChatResponse(message=ChatMessage(role=MessageRole.ASSISTANT, content=f"Result: {last.content}"))
        return ChatResponse(message=ChatMessage(role=MessageRole.ASSISTANT, content="",
                                                additional_kwargs={"tool_calls": [("c1", "route_task", {"task": "weather in Paris?"})]}))

    async def achat_with_tools(self, tools, user_msg=None, chat_history=None, **kw):
        return self._reply(chat_history, tools)

    async def astream_chat_with_tools(self, tools, user_msg=None, chat_history=None, **kw):
        r = self._reply(chat_history, tools)

        async def gen():
            yield r

        return gen()

    def get_tool_calls_from_response(self, response, error_on_no_tool_call=True, **kw):
        return [ToolSelection(tool_id=i, tool_name=n, tool_kwargs=a)
                for i, n, a in response.message.additional_kwargs.get("tool_calls", [])]

    def chat(self, *a, **k): raise NotImplementedError
    def complete(self, *a, **k): raise NotImplementedError
    def stream_chat(self, *a, **k): raise NotImplementedError
    def stream_complete(self, *a, **k): raise NotImplementedError
    async def achat(self, *a, **k): raise NotImplementedError
    async def acomplete(self, *a, **k): raise NotImplementedError
    async def astream_chat(self, *a, **k): raise NotImplementedError
    async def astream_complete(self, *a, **k): raise NotImplementedError


def test_function_agent_routes_and_runs_real_tool():
    world.CALLS.clear()
    t = FakeTransport(world.WEATHER_DECISION)
    weather = FunctionTool.from_defaults(fn=world.get_weather)
    tools, ts = create_tool_router([weather, world.send_email], kinds=world.KINDS, api_key="trk_x",
                                   base_url="http://r.test/v1", transport=t)
    assert [x.metadata.name for x in tools] == ["route_task", "find_tools"]
    llm = FakeLLM()
    SEEN.clear()
    agent = FunctionAgent(tools=tools, llm=llm, system_prompt="x")
    
    async def go():
        return await agent.run("weather in Paris?")

    res = asyncio.run(go())
    assert "18C and sunny in Paris" in str(res)
    assert world.CALLS == ["get_weather"]
    assert SEEN[0] == ["route_task", "find_tools"]
    sess = [c for c in t.calls if c["path"].endswith("/sessions")][0]
    assert sess["headers"]["X-ToolRouter-Client"].startswith("llamaindex/")
    assert {x["name"] for x in sess["body"]["tools"]} == {"get_weather", "send_email"}
    assert "city" in [x for x in sess["body"]["tools"] if x["name"] == "get_weather"][0]["parameters"]["properties"]
    assert ts.stats().routes == 1
