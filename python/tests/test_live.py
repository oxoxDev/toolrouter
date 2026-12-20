"""Live end-to-end: a real agent of each framework, a real model (OpenRouter), the real hosted router.

    set -a; . live.env; set +a; LIVE=1 pytest tests/test_live.py -v -s

Needs TOOLROUTER_URL, TOOLROUTER_API_KEY and OPENROUTER_API_KEY in the environment; skipped without LIVE=1.
Each test asks "What's the weather in Paris?" over the 14 mock tools in world.py, then asserts the real tool ran
and the router answered with savings. Costs cents.
"""
import asyncio
import os

import pytest

import world

pytestmark = pytest.mark.skipif(os.environ.get("LIVE") != "1", reason="set LIVE=1 for live end-to-end runs")

MODEL = os.environ.get("LIVE_MODEL", "openai/gpt-4o-mini")
OR_BASE = "https://openrouter.ai/api/v1"
OR_KEY = os.environ.get("OPENROUTER_API_KEY", "")
TASK = "What's the weather in Paris?"
SYSTEM = "You are a helpful assistant. Use your tools to answer."
RESULTS = {}


def opts():
    return {"api_key": os.environ["TOOLROUTER_API_KEY"], "base_url": os.environ["TOOLROUTER_URL"]}


def check(name, ts, text):
    st = ts.stats()
    sv = ts.last_savings or {}
    RESULTS[name] = {"calls": list(world.CALLS), "routes": st.routes, "tokens_saved": st.tokens_saved,
                     "cost_saved_usd": st.cost_saved_usd, "basis": sv.get("basis"), "answer": (text or "")[:120]}
    assert "get_weather" in world.CALLS, f"the real tool did not run; calls={world.CALLS}, answer={text!r}"
    assert st.routes >= 1
    assert "tokens_saved" in sv and sv.get("basis") == "client", f"no savings from the router: {sv}"
    assert "paris" in (text or "").lower() or "18" in (text or "")


@pytest.fixture(autouse=True)
def fresh():
    world.CALLS.clear()


def test_langchain_create_agent():
    pytest.importorskip("langchain")
    from langchain.agents import create_agent
    from langchain_core.tools import StructuredTool
    from langchain_openai import ChatOpenAI
    from toolrouter.langchain import create_tool_router

    tools, ts = create_tool_router([StructuredTool.from_function(f) for f in world.TOOLS], kinds=world.KINDS, **opts())
    llm = ChatOpenAI(model=MODEL, base_url=OR_BASE, api_key=OR_KEY, temperature=0)
    out = create_agent(llm, tools, system_prompt=SYSTEM).invoke({"messages": [("user", TASK)]})
    check("langchain", ts, out["messages"][-1].content)


def test_langgraph_react_agent():
    pytest.importorskip("langgraph")
    from langchain_core.tools import StructuredTool
    from langchain_openai import ChatOpenAI
    from langgraph.prebuilt import create_react_agent
    from toolrouter.langchain import create_tool_router

    tools, ts = create_tool_router([StructuredTool.from_function(f) for f in world.TOOLS], kinds=world.KINDS, **opts())
    llm = ChatOpenAI(model=MODEL, base_url=OR_BASE, api_key=OR_KEY, temperature=0)
    out = create_react_agent(llm, tools, prompt=SYSTEM).invoke({"messages": [("user", TASK)]})
    check("langgraph", ts, out["messages"][-1].content)


def test_crewai():
    pytest.importorskip("crewai")
    from crewai import LLM, Agent, Crew, Task
    from crewai.tools import tool as crew_tool
    from toolrouter.crewai import create_tool_router

    tools = [crew_tool(f.__name__)(f) for f in world.TOOLS]
    router, ts = create_tool_router(tools, kinds=world.KINDS, **opts())
    llm = LLM(model=f"openai/{MODEL}", base_url=OR_BASE, api_key=OR_KEY, temperature=0)
    agent = Agent(role="Assistant", goal="Answer the user's question using tools", backstory=SYSTEM, tools=[router],
                  llm=llm, allow_delegation=False, verbose=False)
    task = Task(description=TASK, expected_output="A one-sentence answer.", agent=agent)
    out = Crew(agents=[agent], tasks=[task], verbose=False).kickoff()
    check("crewai", ts, str(out))


def test_openai_agents():
    pytest.importorskip("agents")
    from agents import Agent, OpenAIChatCompletionsModel, Runner, set_tracing_disabled
    from openai import AsyncOpenAI
    from toolrouter.openai_agents import create_tool_router

    set_tracing_disabled(True)
    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    model = OpenAIChatCompletionsModel(model=MODEL, openai_client=AsyncOpenAI(base_url=OR_BASE, api_key=OR_KEY))
    out = Runner.run_sync(Agent(name="a", instructions=SYSTEM, model=model, tools=tools), TASK)
    check("openai-agents", ts, out.final_output)


def test_pydantic_ai():
    pytest.importorskip("pydantic_ai")
    from pydantic_ai import Agent
    from pydantic_ai.models.openai import OpenAIChatModel
    from pydantic_ai.providers.openai import OpenAIProvider
    from toolrouter.pydantic_ai import create_tool_router

    toolset, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    model = OpenAIChatModel(MODEL, provider=OpenAIProvider(base_url=OR_BASE, api_key=OR_KEY))
    out = Agent(model, instructions=SYSTEM, toolsets=[toolset]).run_sync(TASK)
    check("pydantic-ai", ts, out.output)


def test_llamaindex():
    pytest.importorskip("llama_index.llms.openai_like")
    from llama_index.core.agent.workflow import FunctionAgent
    from llama_index.llms.openai_like import OpenAILike
    from toolrouter.llamaindex import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    llm = OpenAILike(model=MODEL, api_base=OR_BASE, api_key=OR_KEY, is_chat_model=True, is_function_calling_model=True,
                     temperature=0)
    agent = FunctionAgent(tools=tools, llm=llm, system_prompt=SYSTEM)

    async def go():
        return await agent.run(TASK)

    check("llamaindex", ts, str(asyncio.run(go())))


def test_autogen():
    pytest.importorskip("autogen_ext")
    from autogen_agentchat.agents import AssistantAgent
    from autogen_ext.models.openai import OpenAIChatCompletionClient
    from toolrouter.autogen import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    client = OpenAIChatCompletionClient(
        model=MODEL, base_url=OR_BASE, api_key=OR_KEY, temperature=0,
        model_info={"vision": False, "function_calling": True, "json_output": False, "family": "unknown",
                    "structured_output": False})
    agent = AssistantAgent("a", model_client=client, tools=tools, system_message=SYSTEM, reflect_on_tool_use=True,
                          max_tool_iterations=4)
    res = asyncio.run(agent.run(task=TASK))
    check("autogen", ts, res.messages[-1].content)


def test_google_adk():
    pytest.importorskip("google.adk")
    pytest.importorskip("litellm")
    from google.adk.agents import LlmAgent
    from google.adk.models.lite_llm import LiteLlm
    from google.adk.runners import InMemoryRunner
    from google.genai import types
    from toolrouter.google_adk import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    llm = LiteLlm(model=f"openrouter/{MODEL}", api_key=OR_KEY)
    agent = LlmAgent(name="a", model=llm, instruction=SYSTEM, tools=tools)
    runner = InMemoryRunner(agent=agent, app_name="live")

    async def go():
        s = await runner.session_service.create_session(app_name="live", user_id="u")
        last = ""
        async for ev in runner.run_async(user_id="u", session_id=s.id,
                                         new_message=types.Content(role="user", parts=[types.Part(text=TASK)])):
            if ev.is_final_response() and ev.content and ev.content.parts:
                last = ev.content.parts[0].text or last
        return last

    check("google-adk", ts, asyncio.run(go()))


def test_smolagents():
    pytest.importorskip("smolagents")
    from smolagents import OpenAIServerModel, ToolCallingAgent
    from toolrouter.smolagents import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    model = OpenAIServerModel(model_id=MODEL, api_base=OR_BASE, api_key=OR_KEY, temperature=0)
    out = ToolCallingAgent(tools=tools, model=model, add_base_tools=False, verbosity_level=-1).run(TASK)
    check("smolagents", ts, str(out))


def test_agno():
    pytest.importorskip("agno")
    from agno.agent import Agent
    from agno.models.openai.like import OpenAILike
    from toolrouter.agno import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    model = OpenAILike(id=MODEL, base_url=OR_BASE, api_key=OR_KEY, temperature=0)
    out = Agent(model=model, tools=tools, instructions=SYSTEM).run(TASK)
    check("agno", ts, out.content)


def test_openai_sdk_chat():
    pytest.importorskip("openai")
    from openai import OpenAI
    from toolrouter.openai import create_tool_router

    r = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    text = r.run_chat(OpenAI(base_url=OR_BASE, api_key=OR_KEY), MODEL,
                      [{"role": "system", "content": SYSTEM}, {"role": "user", "content": TASK}], temperature=0)
    check("openai-sdk", r.toolset, text)


def test_anthropic_sdk():
    pytest.importorskip("anthropic")
    from anthropic import Anthropic
    from toolrouter.anthropic import create_tool_router

    r = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    client = Anthropic(base_url="https://openrouter.ai/api", auth_token=OR_KEY, api_key=None)
    text = r.run(client, os.environ.get("LIVE_ANTHROPIC_MODEL", "anthropic/claude-haiku-4.5"),
                 [{"role": "user", "content": TASK}], system=SYSTEM)
    check("anthropic-sdk", r.toolset, text)


def test_dspy():
    pytest.importorskip("dspy")
    import dspy
    from toolrouter.dspy import create_tool_router

    tools, ts = create_tool_router(world.TOOLS, kinds=world.KINDS, **opts())
    lm = dspy.LM(f"openrouter/{MODEL}", api_key=OR_KEY, temperature=0)
    with dspy.context(lm=lm):
        pred = dspy.ReAct("question -> answer", tools=tools)(question=TASK)
    check("dspy", ts, pred.answer)


def teardown_module(module):
    import json
    path = os.environ.get("LIVE_RESULTS")
    if path:
        json.dump(RESULTS, open(path, "w"), indent=2)
