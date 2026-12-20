# Claude Code plugin

The plugin puts the ToolRouter gateway in front of your MCP servers. Instead
of every server's tool definitions, Claude sees four small tools:

| Tool | What it does |
|---|---|
| `route_task` | Route one task. Reads run at once and return their result; writes come back as a proposed call |
| `find_tools` | Ranked tools for a query, with input schemas |
| `call_tool` | Run any catalog tool by name |
| `savings` | Tokens and cost saved this session and over the last 30 days |

## Install

```text
/plugin marketplace add tinyhumansai/toolrouter
/plugin install toolrouter@tinyhumans
```

Set `TOOLROUTER_API_KEY` (a `trk_…` key from the
[dashboard](https://toolrouter.tinyhumans.ai/dashboard)) in the environment
Claude Code starts from.

## Commands

- `/toolrouter:setup`: check the key and the gateway's config.
- `/toolrouter:takeover`: move your existing MCP servers behind the gateway,
  so their definitions leave Claude's context. `/toolrouter:restore` puts them
  back.
- `/toolrouter:savings`: what the router saved this session and over the last
  30 days, in tokens, percent and dollars.

## What you see

Each `route_task` answer ends with a short line such as "ToolRouter saved
~34.6K tokens (92%, ~$0.10 est.) on this task", and the session-start hook mentions
the 30-day total with its percentage. The requests show up on the dashboard under the
`claude-code` client. The figures are estimates; see [[Savings]].
