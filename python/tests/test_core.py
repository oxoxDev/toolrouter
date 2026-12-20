import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
sys.path.insert(0, os.path.dirname(__file__))

from fakes import FakeTransport  # noqa: E402
from toolrouter import Hidden, RoutedToolset, RouterSession, ToolRouter, ToolRouterError, estimate_tokens, resolve_base_url  # noqa: E402

SCHEMA = {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}


def toolset(decision, execute="all", **kw):
    t = FakeTransport(decision, **kw)
    ran = []
    tools = [
        Hidden("get_weather", "Current weather for a city.", lambda a: (ran.append(a), f"sunny in {a['city']}")[1], SCHEMA),
        Hidden("send_email", "Send an email.", lambda a: ran.append(a), {"type": "object", "properties": {}}, kind="write"),
    ]
    return RoutedToolset(tools, client_name="python", api_key="trk_x", base_url="http://r.test/v1", transport=t, execute=execute), t, ran


class CoreTests(unittest.TestCase):
    def test_base_url(self):
        self.assertEqual(resolve_base_url("https://toolrouter.tinyhumans.ai"), "https://toolrouter.tinyhumans.ai/api")
        self.assertEqual(resolve_base_url("http://localhost:8080"), "http://localhost:8080/v1")
        self.assertEqual(resolve_base_url("https://portal.tinyhumans.ai"), "https://portal.tinyhumans.ai/api/router")
        self.assertEqual(resolve_base_url("http://x/v1/"), "http://x/v1")

    def test_client_sends_header_and_key(self):
        t = FakeTransport()
        c = ToolRouter(api_key="trk_x", base_url="http://r.test", transport=t)
        c.create_session([{"name": "a", "description": "d"}])
        h = t.calls[0]["headers"]
        self.assertEqual(h["authorization"], "Bearer trk_x")
        self.assertTrue(h["X-ToolRouter-Client"].startswith("python/"))
        self.assertEqual(t.calls[0]["path"], "/v1/sessions")

    def test_client_names_itself_in_user_agent(self):
        # The hosted router's CDN rejects urllib's default "Python-urllib/x" agent with a 403.
        t = FakeTransport()
        ToolRouter(api_key="trk_x", base_url="http://r.test", transport=t).create_session([{"name": "a", "description": "d"}])
        ua = {k.lower(): v for k, v in t.calls[0]["headers"].items()}.get("user-agent", "")
        self.assertTrue(ua.startswith("toolrouter-python/"), ua)
        t = FakeTransport()
        ToolRouter(base_url="http://r.test", transport=t, headers={"User-Agent": "mine/1"}).savings()
        self.assertEqual(t.calls[0]["headers"]["User-Agent"], "mine/1")

    def test_route_runs_chosen_tool_and_tallies(self):
        ts, t, ran = toolset({"decision": "call", "tool": "get_weather", "args": {"city": "Paris"}, "kind": "read"})
        self.assertEqual(ts.route("weather in Paris"), "sunny in Paris")
        self.assertEqual(ran, [{"city": "Paris"}])
        route = [c for c in t.calls if c["path"].endswith("/route")][0]["body"]
        self.assertEqual(route["baseline"]["context_tokens"], ts.context_tokens)
        self.assertEqual(route["baseline"]["client"], "python")
        s = ts.stats()
        self.assertEqual((s.routes, s.counted), (1, 1))
        self.assertEqual(s.tokens_saved, max(0, ts.context_tokens - ts.replacement_tokens) * 2)

    def test_server_savings_win(self):
        ts, _, _ = toolset({"decision": "call", "tool": "get_weather", "args": {"city": "x"}, "kind": "read",
                            "savings": {"tokens_saved": 1234, "cost_saved_usd": 0.5}})
        ts.route("weather")
        self.assertEqual(ts.stats().tokens_saved, 1234)
        self.assertEqual(ts.stats().cost_saved_usd, 0.5)

    def test_agent_counts_zero_and_clarify_asks(self):
        ts, _, _ = toolset({"decision": "agent", "tools": ["send_email"]})
        self.assertIn("send_email", ts.route("plan a trip"))
        self.assertEqual(ts.stats().tokens_saved, 0)
        ts, _, _ = toolset({"decision": "clarify", "tool": "send_email", "missing": ["to"], "question": "To whom?"})
        self.assertEqual(ts.route("email"), "Need more information: To whom?")

    def test_reads_policy_holds_writes(self):
        ts, _, ran = toolset({"decision": "call", "tool": "send_email", "args": {"to": "a@b.c"}, "kind": "write"}, execute="reads")
        self.assertIn("Not run", ts.route("email a@b.c"))
        self.assertEqual(ran, [])

    def test_tool_errors_go_to_the_model(self):
        t = FakeTransport({"decision": "call", "tool": "boom", "args": {}, "kind": "read"})

        def boom(_):
            raise RuntimeError("nope")

        ts = RoutedToolset([Hidden("boom", "Fails.", boom)], client_name="python", base_url="http://r.test/v1", transport=t)
        self.assertEqual(ts.route("do it"), "Error running boom: nope")

    def test_find_lists_shortlist(self):
        ts, _, _ = toolset({}, shortlist=[{"name": "get_weather", "description": "Current weather for a city."}])
        self.assertEqual(ts.find("weather"), "get_weather: Current weather for a city.")

    def test_session_recreated_once_when_expired(self):
        calls = {"n": 0}
        inner = FakeTransport({"decision": "agent"})

        def transport(method, url, headers, body, timeout):
            if url.endswith("/route"):
                calls["n"] += 1
                if calls["n"] == 1:
                    return 404, {}, json.dumps({"error": {"code": "not_found", "message": "gone"}}).encode()
            return inner(method, url, headers, body, timeout)

        s = RouterSession(ToolRouter(base_url="http://r.test/v1", transport=transport), [{"name": "a", "description": "d"}])
        self.assertEqual(s.route("x").decision, "agent")
        self.assertEqual(len([c for c in inner.calls if c["path"].endswith("/sessions")]), 2)

    def test_errors_carry_code(self):
        c = ToolRouter(base_url="http://r.test/v1", transport=FakeTransport())
        with self.assertRaises(ToolRouterError) as e:
            c._request("GET", "/nope")
        self.assertEqual((e.exception.status, e.exception.code), (404, "not_found"))

    def test_savings_endpoint(self):
        t = FakeTransport(savings={"total": {"tokens_saved": 5}})
        self.assertEqual(ToolRouter(base_url="http://r.test/v1", transport=t).savings(7)["total"]["tokens_saved"], 5)
        self.assertEqual(t.calls[0]["path"], "/v1/savings")

    def test_estimate_tokens(self):
        self.assertEqual(estimate_tokens([{"name": "a", "description": "b"}]), -(-len('{"name":"a","description":"b","input_schema":{}}') // 4))


if __name__ == "__main__":
    unittest.main()


class UserAgentAndHelpers(unittest.TestCase):
    def test_sends_a_non_urllib_user_agent(self):
        # Regression: the hosted router's CDN rejects urllib's default User-Agent with 403 (error 1010).
        t = FakeTransport({"decision": "agent"})
        ToolRouter(api_key="k", base_url="http://r.test/v1", transport=t).create_session([{"name": "a"}])
        ua = t.calls[0]["headers"]["User-Agent"]
        self.assertTrue(ua.startswith("toolrouter-python/"))
        self.assertNotIn("urllib", ua)

    def test_callable_to_hidden_builds_a_schema_from_hints(self):
        from toolrouter import callable_to_hidden

        def f(city: str, days: int = 3, tags: list = None) -> str:
            """Forecast."""
            return city

        h = callable_to_hidden(f)
        self.assertEqual(h.parameters["required"], ["city"])
        self.assertEqual(h.parameters["properties"]["days"], {"type": "integer"})
        self.assertEqual(h.description, "Forecast.")
        self.assertEqual(h.run({"city": "Rome"}), "Rome")

    def test_async_tools_are_awaited(self):
        from toolrouter import Hidden, RoutedToolset

        async def run(a):
            return "async " + a["x"]

        t = FakeTransport({"decision": "call", "tool": "t", "args": {"x": "1"}, "kind": "read"})
        ts = RoutedToolset([Hidden("t", "d", run)], client_name="python", api_key="k", base_url="http://r.test/v1",
                           transport=t)
        self.assertEqual(ts.route("do t"), "async 1")
