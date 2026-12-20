# ToolRouter for OpenClaw

[OpenClaw](https://docs.openclaw.ai) is an open-source personal AI agent (formerly Clawdbot and
Moltbot) that uses MCP servers and skills. ToolRouter fits it as an **MCP server** (the
`toolrouter-mcp` gateway, which routes over your other MCP servers) plus a **skill** that tells the
agent to use it. No OpenClaw-specific code is needed, so this is configuration only.

## 1. Add the gateway as an MCP server

OpenClaw keeps MCP server definitions under `mcp.servers` in its config, and has a CLI for it:

```sh
openclaw mcp add toolrouter \
  --command npx \
  --arg -y --arg -p --arg @tinyhumansai/toolrouter --arg toolrouter-mcp
openclaw mcp doctor toolrouter --probe
```

Give the process its key. The gateway reads `TOOLROUTER_API_KEY` (from
https://toolrouter.tinyhumans.ai/dashboard). The same entry as config is in
[`openclaw.config.json5`](openclaw.config.json5). Put the other MCP servers you want routed in the
gateway's own config file (`TOOLROUTER_CONFIG`, `.mcp.json` format; see the
[gateway docs](../../packages/toolrouter/README.md#mcp-gateway)) and remove them from OpenClaw's
`mcp.servers`, so the agent sees a few tools (`route_task`, `find_tools`, `call_tool`, `savings`) instead of all of
theirs.

## 2. Add the skill

Skills are directories with a `SKILL.md`. Copy [`skills/toolrouter`](skills/toolrouter) into
`<workspace>/skills/` (highest precedence) or `~/.agents/skills/`:

```sh
cp -r skills/toolrouter ~/.openclaw/workspace/skills/   # your workspace path may differ
```

## What you save

Each MCP server you move behind the gateway is a set of tool definitions the model stops carrying in
its prompt. The gateway measures them, sends the baseline with each route, and the router reports
tokens and cost saved (est.). Method: https://toolrouter.tinyhumans.ai/docs/Savings.

## Not verified

Written from OpenClaw's public docs, not from a running OpenClaw. Not checked: how to pass environment
variables to a stdio server (`env` in config, or an `openclaw mcp add` flag; the docs page we read shows
no such flag), the exact workspace path for skills on your install, and whether your OpenClaw version
hides MCP tools by default. If `openclaw mcp doctor` fails, fix it there; the gateway itself is tested
with Claude Code and the MCP SDK.
