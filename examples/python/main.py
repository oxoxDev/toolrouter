"""Route two tools with ToolRouter. Needs TOOLROUTER_API_KEY and `pip install tinyhumansai-toolrouter` (no LLM key).

    TOOLROUTER_API_KEY=trk_… python examples/python/main.py
"""
from toolrouter import Hidden, RoutedToolset

tools = [
    Hidden("get_weather", "Current weather for a city.", lambda a: f"It is 18C and sunny in {a['city']}.",
           {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}, kind="read"),
    Hidden("send_email", "Send an email to a recipient with a subject and body.", lambda a: f"Email sent to {a['to']}.",
           {"type": "object", "required": ["to", "subject", "body"],
            "properties": {"to": {"type": "string"}, "subject": {"type": "string"}, "body": {"type": "string"}}},
           kind="write"),
]
router = RoutedToolset(tools, client_name="python")
print(router.route("what's the weather in Lisbon?"))
print(router.route("email bob@acme.com that the deck is ready"))
print("savings (est.):", router.stats())
