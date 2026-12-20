export interface Call {
  method: string;
  path: string;
  headers: Record<string, string>;
  body?: any;
}

/** A fake `fetch` answering by handler; records every call. */
export function fakeFetch(handler: (c: Call) => { status?: number; body?: unknown }) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL, init: RequestInit = {}) => {
    const u = new URL(String(url));
    const c: Call = {
      method: init.method ?? "GET",
      path: u.pathname,
      headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(c);
    const r = handler(c);
    return new Response(JSON.stringify(r.body ?? {}), {
      status: r.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fetch: fn, calls };
}

export type DecisionBody = Record<string, unknown>;

/**
 * Router server stand-in: sessions, route, shortlist. The decision is fixed, or computed from the route
 * request (so a test can answer per task).
 */
export function fakeRouter(decision: DecisionBody | ((req: any) => DecisionBody), shortlist: unknown[] = []) {
  return fakeFetch((c) => {
    if (c.method === "POST" && c.path.endsWith("/sessions"))
      return { body: { session_id: "s1", fingerprint: "f", tools: c.body?.tools?.length ?? 0, reused: 0, added: c.body?.tools?.length ?? 0 } };
    if (c.path.endsWith("/route")) {
      const d = typeof decision === "function" ? decision(c.body) : decision;
      return { body: { backend: "fake", route_id: "r1", confidence: 0.9, ...d } };
    }
    if (c.path.endsWith("/shortlist")) return { body: { session_id: "s1", tools: shortlist } };
    return { status: 404, body: { error: { code: "not_found", message: "no route" } } };
  });
}
