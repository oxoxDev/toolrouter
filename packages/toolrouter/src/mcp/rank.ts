/**
 * Local BM25 over tool names and descriptions, for `find_tools` when the
 * server has no shortlist endpoint (Portal; the router server and
 * toolrouter.tinyhumans.ai have one). No network, no model.
 */
import type { Tool } from "../types.js";

const STOP = new Set(["a", "an", "the", "to", "of", "for", "in", "on", "and", "or", "with", "my", "me", "i", "is", "it", "this", "that", "by", "from"]);

/** Lowercase word tokens; splits snake_case, kebab-case and camelCase. */
export function tokens(text: string): string[] {
  return text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t && !STOP.has(t));
}

/** The `k` best tools for `query`, best first; tools that share no word with it are left out. */
export function rankTools(tools: Tool[], query: string, k: number): Array<{ tool: Tool; score: number }> {
  const docs = tools.map((t) => {
    // The name counts twice: it is the densest description of what a tool does.
    const name = tokens(t.name);
    return [...name, ...name, ...tokens(t.description ?? "")];
  });
  const avg = docs.reduce((n, d) => n + d.length, 0) / Math.max(1, docs.length);
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const q = [...new Set(tokens(query))];
  const k1 = 1.2;
  const b = 0.75;
  return docs
    .map((d, i) => {
      let score = 0;
      for (const t of q) {
        const f = d.filter((x) => x === t).length;
        if (!f) continue;
        const n = df.get(t) ?? 0;
        const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
        score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg));
      }
      return { tool: tools[i]!, score };
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}
