import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
sys.path.insert(0, os.path.dirname(__file__))

try:
    from langchain_core.tools import tool
    from toolrouter.langchain import create_tool_router
except ImportError:  # extra not installed
    tool = None

from fakes import FakeTransport  # noqa: E402


@unittest.skipIf(tool is None, "langchain-core not installed")
class LangChainTests(unittest.TestCase):
    def test_route_task_runs_langchain_tool(self):
        @tool
        def get_weather(city: str) -> str:
            """Current weather for a city."""
            return f"sunny in {city}"

        t = FakeTransport({"decision": "call", "tool": "get_weather", "args": {"city": "Rome"}, "kind": "read"},
                          shortlist=[{"name": "get_weather", "description": "Current weather for a city."}])
        tools, ts = create_tool_router([get_weather], api_key="trk_x", base_url="http://r.test/v1", transport=t)
        self.assertEqual([x.name for x in tools], ["route_task", "find_tools"])
        self.assertEqual(tools[0].invoke({"task": "weather in Rome"}), "sunny in Rome")
        create = [c for c in t.calls if c["path"].endswith("/sessions")][0]["body"]
        self.assertIn("city", create["tools"][0]["parameters"]["properties"])
        self.assertTrue([c for c in t.calls if c["path"].endswith("/sessions")][0]["headers"]["X-ToolRouter-Client"].startswith("langchain/"))
        self.assertEqual(tools[1].invoke({"query": "weather"}), "get_weather: Current weather for a city.")
        self.assertEqual(ts.stats().routes, 1)


if __name__ == "__main__":
    unittest.main()
