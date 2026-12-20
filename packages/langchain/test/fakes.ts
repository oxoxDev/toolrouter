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
    const status = r.status ?? 200;
    return new Response(JSON.stringify(r.body ?? {}), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fetch: fn, calls };
}

/** Router server stand-in: sessions, route (decision supplied by the test), shortlist. */
export function fakeRouter(decision: Record<string, unknown>, shortlist: unknown[] = []) {
  return fakeFetch((c) => {
    if (c.method === "POST" && c.path.endsWith("/sessions")) return { body: { session_id: "s1", fingerprint: "f", tools: 2, reused: 0, added: 2 } };
    if (c.path.endsWith("/route")) return { body: { backend: "fake", route_id: "r1", confidence: 0.9, ...decision } };
    if (c.path.endsWith("/shortlist")) return { body: { session_id: "s1", tools: shortlist } };
    return { status: 404, body: { error: { code: "not_found", message: "no route" } } };
  });
}
