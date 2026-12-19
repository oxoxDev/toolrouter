#!/usr/bin/env node
// SessionStart hook: tell Claude which services sit behind the tool router, so it
// reaches them through route_task instead of looking for their tools. Reads the
// gateway's configs for the server names, and the gateway's cache for tool
// counts. Prints nothing when nothing is routed. Never fails the session.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const env = process.env;
const read = (p) => {
  try {
    return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : undefined;
  } catch {
    return undefined;
  }
};

try {
  const files = env.TOOLROUTER_CONFIG
    ? [resolve(env.TOOLROUTER_CONFIG)]
    : [join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "toolrouter", "config.json"), resolve(env.CLAUDE_PROJECT_DIR || ".", ".toolrouter.json")];
  const names = new Set();
  for (const f of files) for (const [n, c] of Object.entries(read(f)?.mcpServers ?? {})) if (!c?.disabled) names.add(n);
  if (names.size) {
    const counts = read(join(env.XDG_CACHE_HOME || join(homedir(), ".cache"), "toolrouter", "catalog.json"))?.servers ?? {};
    const list = [...names].map((n) => (counts[n] ? `${n} (${counts[n]} tools)` : n)).join(", ");
    const additionalContext =
      `Tool router: these services are connected through the toolrouter MCP server, and their own tools are not loaded in this session: ${list}. ` +
      `For any action on them, call the toolrouter route_task tool with one self-contained, plain-words task; it picks the tool and fills its arguments. ` +
      `If it answers 'agent', use find_tools and call_tool. Do not tell the user these services are unavailable because their tools are missing.`;
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } }));
  }
} catch {
  // Never block a session over this note.
}
