---
description: Set up the tool router gateway (router URL, API key, and which MCP servers it routes over)
---

Help the user set up the toolrouter plugin. Work through these steps, checking
each before moving on, and change nothing without saying what you will write.

1. **Router.** The gateway uses Portal, the hosted router
   (`https://portal.tinyhumans.ai/api/router`), unless `TOOLROUTER_URL` names
   another (a self-hosted router, e.g. `http://localhost:8080`). It needs
   `TOOLROUTER_API_KEY`: a Portal API key (`ptl_…`, created in Portal under API
   keys), and a funded Portal account, since routing calls are billed. Check
   whether the variables are set in the environment Claude Code was started in
   (never print the key's value). If not, tell the user what to export in their
   shell profile, then restart Claude Code.

2. **Servers.** The gateway routes over the MCP servers listed in a config
   file: `TOOLROUTER_CONFIG` if set, else `.toolrouter.json` in the project,
   else `~/.config/toolrouter/config.json`. It uses the `.mcp.json` format:

   ```json
   {
     "mcpServers": {
       "github": { "command": "npx", "args": ["-y", "@modelcontextprotocol/server-github"], "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${GITHUB_PERSONAL_ACCESS_TOKEN}" } },
       "linear": { "url": "https://mcp.linear.app/mcp", "headers": { "Authorization": "Bearer ${LINEAR_API_KEY}" } }
     },
     "execute": "reads"
   }
   ```

   Offer to build it from servers the user already has (their project
   `.mcp.json` or the servers listed by `claude mcp list`). Keep secrets as
   `${VAR}` references, never literal values. `.toolrouter.json` should be
   git-ignored if it names anything private.

   Servers moved behind the gateway can be removed from Claude Code's own MCP
   config, so their tools stop filling the context. Ask before removing any.

3. **Policy.** `execute` (or `TOOLROUTER_EXECUTE`) sets which routed calls run
   without a confirmation step: `reads` (default), `all` or `none`.

4. **Check.** After the user restarts Claude Code, call `find_tools` with a
   simple query and show which tools came back.

$ARGUMENTS
