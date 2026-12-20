import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
sys.path.insert(0, os.path.dirname(__file__))

try:
    from crewai.tools import BaseTool
    from pydantic import BaseModel
    from toolrouter.crewai import create_tool_router
except ImportError:  # extra not installed
    BaseTool = None

from fakes import FakeTransport  # noqa: E402


@unittest.skipIf(BaseTool is None, "crewai not installed")
class CrewAITests(unittest.TestCase):
    def test_route_task_runs_crewai_tool(self):
        class In(BaseModel):
            city: str

        class Weather(BaseTool):
            name: str = "get_weather"
            description: str = "Current weather for a city."
            args_schema: type = In

            def _run(self, city: str) -> str:
                return f"sunny in {city}"

        t = FakeTransport({"decision": "call", "tool": "get_weather", "args": {"city": "Rome"}, "kind": "read"})
        tool, ts = create_tool_router([Weather()], api_key="trk_x", base_url="http://r.test/v1", transport=t)
        self.assertEqual(tool.run(task="weather in Rome"), "sunny in Rome")
        self.assertEqual(ts.stats().routes, 1)


if __name__ == "__main__":
    unittest.main()
