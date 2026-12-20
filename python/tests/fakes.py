import json
from urllib.parse import urlparse


class FakeTransport:
    """Stands in for the router server: records calls, answers route with `decision`."""

    def __init__(self, decision=None, shortlist=None, savings=None):
        self.decision = decision or {}
        self.shortlist = shortlist or []
        self.savings = savings or {}
        self.calls = []

    def __call__(self, method, url, headers, body, timeout):
        path = urlparse(url).path
        data = json.loads(body) if body else None
        self.calls.append({"method": method, "path": path, "headers": headers, "body": data})
        if method == "POST" and path.endswith("/sessions"):
            return 200, {}, json.dumps({"session_id": "s1", "tools": len(data["tools"])}).encode()
        if path.endswith("/route"):
            return 200, {}, json.dumps({"backend": "fake", "route_id": "r1", "confidence": 0.9, **self.decision}).encode()
        if path.endswith("/shortlist"):
            return 200, {}, json.dumps({"session_id": "s1", "tools": self.shortlist}).encode()
        if path.endswith("/savings"):
            return 200, {}, json.dumps(self.savings).encode()
        return 404, {}, json.dumps({"error": {"code": "not_found", "message": "no route"}}).encode()
