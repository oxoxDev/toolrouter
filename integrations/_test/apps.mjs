// Registry of the app configs under integrations/ and plugins/: where each lives, how to parse it,
// and how the app would launch the gateway (command, args, env after the app's own variable syntax).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
export const readJson = (p) => JSON.parse(read(p));
export { read };

/** The TOML subset the Codex config uses: [tables], key = "str" | int | ["a", "b"]. */
export function parseToml(src) {
  const out = {};
  let cur = out;
  for (const raw of src.split("\n")) {
    const line = raw.replace(/^\s*#.*$/, "").trim();
    if (!line) continue;
    let m = line.match(/^\[([^\]]+)\]$/);
    if (m) {
      cur = out;
      for (const k of m[1].split(".")) cur = cur[k] ??= {};
      continue;
    }
    m = line.match(/^([A-Za-z0-9_]+)\s*=\s*(.+)$/);
    if (!m) throw new Error(`TOML: cannot parse line: ${line}`);
    cur[m[1]] = JSON.parse(m[2].replace(/\s+#.*$/, ""));
  }
  return out;
}

/** The YAML subset of .continue/mcpServers/*.yaml: scalars, one list of server maps, nested env map. */
export function parseContinueYaml(src) {
  const out = { mcpServers: [] };
  let server, key;
  const scalar = (v) => v.trim().replace(/^"(.*)"$/, "$1");
  for (const raw of src.split("\n")) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    const indent = raw.match(/^ */)[0].length;
    const line = raw.trim();
    if (indent === 0) {
      const [k, v] = line.split(/:\s*(.*)/);
      if (k === "mcpServers") continue;
      out[k] = scalar(v);
    } else if (line.startsWith("- name:") && indent === 2) {
      server = { name: scalar(line.slice(7)) };
      out.mcpServers.push(server);
    } else if (indent === 4 && /^[a-z]+:/.test(line)) {
      const [k, v] = line.split(/:\s*(.*)/);
      key = k;
      if (v) server[k] = scalar(v);
      else server[k] = k === "args" ? [] : {};
    } else if (indent === 6 && line.startsWith("- ")) server[key].push(scalar(line.slice(2)));
    else if (indent === 6) {
      const [k, v] = line.split(/:\s*(.*)/);
      server[key][k] = v.trim();
    }
  }
  return out;
}

/** Each app: file, parse, `server(cfg)` -> {command,args,env}, and `resolve(value, vars)` for its variable syntax. */
const json = (file) => () => readJson(file);
const sub = (re) => (v, vars) => v.replace(re, (_, n) => vars[n] ?? "");
export const APPS = {
  "claude-desktop": { file: "integrations/claude-desktop/claude_desktop_config.json", parse: json("integrations/claude-desktop/claude_desktop_config.json"), server: (c) => c.mcpServers.toolrouter, resolve: (v) => v, literalKey: true, rules: "integrations/claude-desktop/instructions.md" },
  cursor: { file: "integrations/cursor/.cursor/mcp.json", parse: json("integrations/cursor/.cursor/mcp.json"), server: (c) => c.mcpServers.toolrouter, resolve: sub(/\$\{env:([A-Z0-9_]+)\}/g), rules: "integrations/cursor/.cursor/rules/toolrouter.mdc" },
  vscode: { file: "integrations/vscode/.vscode/mcp.json", parse: json("integrations/vscode/.vscode/mcp.json"), server: (c) => c.servers.toolrouter, resolve: (v, vars) => v.replace(/\$\{input:toolrouter-api-key\}/g, vars.TOOLROUTER_API_KEY ?? ""), rules: "integrations/vscode/.github/copilot-instructions.md" },
  "vscode-portable": { file: "integrations/vscode/.mcp.json", parse: json("integrations/vscode/.mcp.json"), server: (c) => c.mcpServers.toolrouter, resolve: sub(/\$\{([A-Z0-9_]+)\}/g), id: "vscode" },
  codex: { file: "integrations/codex/config.toml", parse: () => parseToml(read("integrations/codex/config.toml")), server: (c) => ({ ...c.mcp_servers.toolrouter, env: { ...c.mcp_servers.toolrouter.env, TOOLROUTER_API_KEY: "${env_vars}" } }), resolve: (v, vars) => (v === "${env_vars}" ? vars.TOOLROUTER_API_KEY : v), rules: "integrations/codex/AGENTS.md" },
  "gemini-cli": { file: "plugins/gemini-cli/gemini-extension.json", parse: json("plugins/gemini-cli/gemini-extension.json"), server: (c) => c.mcpServers.toolrouter, resolve: sub(/\$\{?([A-Z0-9_]+)\}?/g), rules: "plugins/gemini-cli/GEMINI.md" },
  windsurf: { file: "integrations/windsurf/mcp_config.json", parse: json("integrations/windsurf/mcp_config.json"), server: (c) => c.mcpServers.toolrouter, resolve: sub(/\$\{env:([A-Z0-9_]+)\}/g), rules: "integrations/windsurf/.windsurf/rules/toolrouter.md" },
  cline: { file: "integrations/cline/cline_mcp_settings.json", parse: json("integrations/cline/cline_mcp_settings.json"), server: (c) => c.mcpServers.toolrouter, resolve: (v) => v, literalKey: true, rules: "integrations/cline/.clinerules/toolrouter.md" },
  continue: { file: "integrations/continue/.continue/mcpServers/toolrouter.yaml", parse: () => parseContinueYaml(read("integrations/continue/.continue/mcpServers/toolrouter.yaml")), server: (c) => c.mcpServers[0], resolve: sub(/\$\{\{\s*secrets\.([A-Z0-9_]+)\s*\}\}/g), rules: "integrations/continue/.continue/rules/toolrouter.md" },
  zed: { file: "integrations/zed/settings.json", parse: json("integrations/zed/settings.json"), server: (c) => c.context_servers.toolrouter, resolve: (v) => v, literalKey: true, rules: "integrations/zed/.rules" },
};

/** What the app would start, with the gateway swapped for the local build (npx cannot fetch an unpublished 0.5.0). */
export function launch(appId, vars, { useNpx = false, demoServer, gatewayConfig, localCli }) {
  const app = APPS[appId];
  const s = app.server(app.parse());
  const env = {};
  for (const [k, v] of Object.entries(s.env ?? {})) env[k] = app.resolve(v, vars);
  if (app.literalKey) env.TOOLROUTER_API_KEY = vars.TOOLROUTER_API_KEY; // the user pastes their key over the placeholder
  const base = { ...process.env, ...env, TR_DEMO_SERVER: demoServer, TOOLROUTER_CONFIG: gatewayConfig };
  if (vars.TOOLROUTER_URL) base.TOOLROUTER_URL = vars.TOOLROUTER_URL;
  if (useNpx) return { command: s.command, args: s.args, env: base };
  return { command: "node", args: [localCli], env: base };
}
