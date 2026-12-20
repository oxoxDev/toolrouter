// Code by Zapier (JavaScript). Input Data: apiKey (TOOLROUTER_API_KEY), task, toolsJson (JSON array of tools).
// Output: decision, tool, argsJson, question, savings_line. Pair with a Filter / Paths step on `decision`.
const base = "https://toolrouter.tinyhumans.ai/api";
const headers = { Authorization: `Bearer ${inputData.apiKey}`, "Content-Type": "application/json", "X-ToolRouter-Client": "zapier" };

const post = async (path, body) => {
  const res = await fetch(base + path, { method: "POST", headers, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(`ToolRouter ${res.status}: ${json?.error?.message ?? "error"}`);
  return json;
};

const session = await post("/sessions", { tools: JSON.parse(inputData.toolsJson) });
let route;
for (let i = 0; i < 5; i++) {
  try { route = await post(`/sessions/${session.session_id}/route`, { task: inputData.task }); break; }
  catch (e) { if (!/index/i.test(e.message) || i === 4) throw e; await new Promise((r) => setTimeout(r, 1000)); }
}
const s = route.savings ?? {};
const pct = s.pct_saved ?? (s.context_tokens * s.frontier_reads > 0 ? Math.round((1000 * (s.tokens_saved ?? 0)) / (s.context_tokens * s.frontier_reads)) / 10 : 0);
return {
  decision: route.decision,
  tool: route.tool ?? "",
  argsJson: JSON.stringify(route.args ?? {}),
  question: route.question ?? "",
  savings_line: `ToolRouter saved ~${s.tokens_saved ?? 0} tokens (${pct}%, ~$${(s.cost_saved_usd ?? 0).toFixed(3)} est.)`,
};
