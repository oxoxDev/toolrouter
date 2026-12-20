"""An OpenAI-compatible chat/completions endpoint as an httpx MockTransport: lets a framework's real OpenAI
model class run its real loop offline. Turn 1 calls `route_task`; later turns answer with the tool output."""
import json

import httpx


class ChatMock:
    def __init__(self, task="weather in Paris?", tool="route_task"):
        self.requests = []
        self.task = task
        self.tool = tool

    def __call__(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        self.requests.append(body)
        msgs = body["messages"]
        base = {"id": "x", "object": "chat.completion", "created": 0, "model": body.get("model", "m"),
                "usage": {"prompt_tokens": 1, "completion_tokens": 1, "total_tokens": 2}}
        if msgs[-1]["role"] == "tool":
            msg = {"role": "assistant", "content": f"Result: {msgs[-1]['content']}"}
            fin = "stop"
        else:
            msg = {"role": "assistant", "content": None, "tool_calls": [{
                "id": "call_1", "type": "function",
                "function": {"name": self.tool, "arguments": json.dumps({"task": self.task})}}]}
            fin = "tool_calls"
        return httpx.Response(200, json={**base, "choices": [{"index": 0, "message": msg, "finish_reason": fin}]})

    def client(self):
        return httpx.Client(transport=httpx.MockTransport(self))

    def aclient(self):
        return httpx.AsyncClient(transport=httpx.MockTransport(self))

    def tool_names(self, i=0):
        return [t["function"]["name"] for t in self.requests[i].get("tools", [])]
