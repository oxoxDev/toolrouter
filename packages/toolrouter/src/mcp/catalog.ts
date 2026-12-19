/**
 * The gateway's tool catalog: the tools of downstream MCP servers (which it
 * can run) plus plain tool definitions from the config (which it can only
 * route, never run).
 *
 * Config file (`TOOLROUTER_CONFIG`, else `./.toolrouter.json`, else
 * `~/.config/toolrouter/config.json`), in the same
 * shape as Claude's `.mcp.json` plus a few keys:
 *
 * ```json
 * {
 *   "mcpServers": {
 *     "github": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-github"], "env": { "GITHUB_TOKEN": "${GITHUB_TOKEN}" } },
 *     "linear": { "url": "https://mcp.linear.app/mcp", "headers": { "Authorization": "Bearer ${LINEAR_KEY}" } }
 *   },
 *   "tools": [{ "name": "crm_find_contact", "description": "Find a contact", "parameters": { "type": "object" } }],
 *   "execute": "reads"
 * }
 * ```
 *
 * `${VAR}` in any string is replaced from the environment.
 */
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { ExecutePolicy } from "../shim.js";
import type { Scope, Tool } from "../types.js";

export type ServerConfig =
  | { command: string; args?: string[]; env?: Record<string, string>; cwd?: string; disabled?: boolean }
  | { url: string; headers?: Record<string, string>; disabled?: boolean };

export interface GatewayConfig {
  mcpServers?: Record<string, ServerConfig>;
  /** Tools to route over that the gateway cannot run (the host runs them). */
  tools?: Tool[];
  execute?: ExecutePolicy;
  scope?: Scope;
}

/** The part of an MCP `Client` the gateway uses (tests pass in-memory clients). */
export interface McpClientLike {
  listTools(params?: { cursor?: string }): Promise<{ tools: McpTool[]; nextCursor?: string }>;
  callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<unknown>;
  close?(): Promise<void>;
}

export interface McpTool {
  name: string;
  title?: string;
  description?: string;
  inputSchema: Record<string, unknown>;
  annotations?: { title?: string; readOnlyHint?: boolean; destructiveHint?: boolean };
}

/** A catalog entry: the tool as the router sees it, and how to run it, if the gateway can. */
export interface CatalogEntry {
  tool: Tool;
  server?: string;
  client?: McpClientLike;
  /** The tool's name on its server. */
  remoteName?: string;
}

export class Catalog {
  private readonly byName = new Map<string, CatalogEntry>();
  /** Servers that failed to connect, with why. */
  readonly failures: Array<{ server: string; error: string }> = [];
  private readonly clients: McpClientLike[] = [];

  get entries(): CatalogEntry[] {
    return [...this.byName.values()];
  }
  get tools(): Tool[] {
    return this.entries.map((e) => e.tool);
  }
  get(name: string): CatalogEntry | undefined {
    return this.byName.get(name);
  }

  /** Add a plain tool (routable, not runnable). Replaces one with the same name. */
  addTool(tool: Tool): void {
    this.byName.set(tool.name, { tool });
  }

  /** Add every tool of a connected MCP server as `<server>_<tool>`. */
  async addServer(server: string, client: McpClientLike): Promise<number> {
    this.clients.push(client);
    let cursor: string | undefined;
    let n = 0;
    do {
      const page = await client.listTools(cursor ? { cursor } : undefined);
      for (const t of page.tools) {
        const name = this.uniqueName(toolName(server, t.name));
        this.byName.set(name, { tool: fromMcp(name, server, t), server, client, remoteName: t.name });
        n++;
      }
      cursor = page.nextCursor;
    } while (cursor);
    return n;
  }

  async close(): Promise<void> {
    await Promise.allSettled(this.clients.map((c) => c.close?.()));
  }

  private uniqueName(name: string): string {
    if (!this.byName.has(name)) return name;
    for (let i = 2; ; i++) {
      const suffix = `_${i}`;
      const candidate = name.slice(0, 128 - suffix.length) + suffix;
      if (!this.byName.has(candidate)) return candidate;
    }
  }
}

/** `<server>_<tool>`, limited to the router's name charset and length. */
export function toolName(server: string, tool: string): string {
  return `${server}_${tool}`.replace(/[^a-zA-Z0-9_.:-]/g, "_").slice(0, 128);
}

/** An MCP tool as a router tool. Read/write comes from the MCP annotations when they say. */
export function fromMcp(name: string, server: string, t: McpTool): Tool {
  const a = t.annotations ?? {};
  const kind = a.readOnlyHint === true ? "read" : a.readOnlyHint === false || a.destructiveHint === true ? "write" : undefined;
  const title = t.title ?? a.title;
  const description = (t.description?.trim() || title || t.name).slice(0, 16_000);
  return { name, description, parameters: t.inputSchema, integration: server, ...(kind ? { kind } : {}) };
}

/**
 * Read the config file: `path`, else `TOOLROUTER_CONFIG`, else `./.toolrouter.json`, else
 * `~/.config/toolrouter/config.json`. No file → empty config; a named file that is missing throws.
 */
export function loadConfig(path?: string, env: NodeJS.ProcessEnv = process.env): { config: GatewayConfig; path?: string } {
  const explicit = path || env.TOOLROUTER_CONFIG || undefined;
  const candidates = explicit
    ? [resolve(explicit)]
    : [resolve(".toolrouter.json"), join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "toolrouter", "config.json")];
  const file = candidates.find((f) => existsSync(f));
  if (!file) {
    if (explicit) throw new Error(`toolrouter config not found: ${candidates[0]}`);
    return { config: {} };
  }
  const raw = JSON.parse(readFileSync(file, "utf8"));
  return { config: expandEnv(raw, env) as GatewayConfig, path: file };
}

/** Replace `${VAR}` (and `${VAR:-default}`) in every string. */
export function expandEnv(v: unknown, env: NodeJS.ProcessEnv): unknown {
  if (typeof v === "string") return v.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g, (_, k, d) => env[k] ?? d ?? "");
  if (Array.isArray(v)) return v.map((x) => expandEnv(x, env));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, expandEnv(x, env)]));
  return v;
}

/** Connect to one configured server over stdio or Streamable HTTP. */
export async function connectServer(name: string, cfg: ServerConfig): Promise<McpClientLike> {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const client = new Client({ name: `toolrouter-gateway/${name}`, version: "0.1.0" });
  if ("command" in cfg) {
    const { StdioClientTransport, getDefaultEnvironment } = await import("@modelcontextprotocol/sdk/client/stdio.js");
    await client.connect(
      new StdioClientTransport({
        command: cfg.command,
        args: cfg.args ?? [],
        env: { ...getDefaultEnvironment(), ...cfg.env },
        cwd: cfg.cwd,
        stderr: "ignore",
      }),
    );
  } else {
    const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
    await client.connect(new StreamableHTTPClientTransport(new URL(cfg.url), { requestInit: { headers: cfg.headers ?? {} } }));
  }
  return client;
}

/** Build the catalog from a config: connect every enabled server (failures are recorded, not thrown). */
export async function buildCatalog(
  config: GatewayConfig,
  connect: (name: string, cfg: ServerConfig) => Promise<McpClientLike> = connectServer,
): Promise<Catalog> {
  const catalog = new Catalog();
  const servers = Object.entries(config.mcpServers ?? {}).filter(([, c]) => !c.disabled);
  const clients = await Promise.allSettled(servers.map(([name, cfg]) => connect(name, cfg)));
  for (const [i, r] of clients.entries()) {
    const name = servers[i]![0];
    try {
      if (r.status === "rejected") throw r.reason;
      await catalog.addServer(name, r.value);
    } catch (err) {
      catalog.failures.push({ server: name, error: err instanceof Error ? err.message : String(err) });
    }
  }
  for (const t of config.tools ?? []) catalog.addTool(t);
  return catalog;
}
