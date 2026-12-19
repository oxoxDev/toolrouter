#!/usr/bin/env node
/**
 * `toolrouter-mcp`: run the tool router gateway as an MCP server over stdio.
 *
 * Environment:
 * - `TOOLROUTER_URL` (default Portal, https://portal.tinyhumans.ai/api/router) and `TOOLROUTER_API_KEY`
 *   (a Portal key, `ptl_…`): the router.
 * - `TOOLROUTER_CONFIG`: the gateway config (default `./.toolrouter.json`, then `~/.config/toolrouter/config.json`).
 * - `TOOLROUTER_EXECUTE`: `reads` (default), `all` or `none`; overrides the config's `execute`.
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { ToolRouter } from "./client.js";
import { buildCatalog, loadConfig } from "./mcp/catalog.js";
import { createGatewayServer, VERSION } from "./mcp/server.js";
import type { ExecutePolicy } from "./shim.js";

const arg = process.argv[2];
if (arg === "--version" || arg === "-v") {
  console.log(VERSION);
  process.exit(0);
}
if (arg === "--help" || arg === "-h") {
  console.log("toolrouter-mcp: the tool router as an MCP gateway over stdio.\nEnv: TOOLROUTER_URL, TOOLROUTER_API_KEY, TOOLROUTER_CONFIG, TOOLROUTER_EXECUTE=reads|all|none");
  process.exit(0);
}

const { config, path } = loadConfig(arg);
const policy = (process.env.TOOLROUTER_EXECUTE || config.execute || "reads") as ExecutePolicy;
if (!["reads", "all", "none"].includes(policy)) {
  console.error(`toolrouter-mcp: TOOLROUTER_EXECUTE must be reads, all or none (got ${policy})`);
  process.exit(2);
}
const catalog = buildCatalog(config);
catalog.then(
  (c) => {
    console.error(`toolrouter-mcp: ${c.tools.length} tools from ${path ?? "no config file"}`);
    for (const f of c.failures) console.error(`toolrouter-mcp: server ${f.server} failed: ${f.error}`);
  },
  (err) => console.error(`toolrouter-mcp: catalog failed: ${err}`),
);

const server = createGatewayServer({ catalog, router: new ToolRouter(), execute: policy, scope: config.scope });
await server.connect(new StdioServerTransport());

const shutdown = async () => {
  await (await catalog.catch(() => undefined))?.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
