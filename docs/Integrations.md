# Integrations

ToolRouter fits wherever an agent framework gives the model a list of tools:
replace the list with the router, run the call it picks with your own tool
code, and fall back to your agent on an `agent` answer.

The integration packages live under
[`packages/`](https://github.com/tinyhumansai/toolrouter/tree/main/packages) in
the repository, each with its own README:

| Framework | How |
|---|---|
| LangChain | A router tool (and retriever of tools) for LangChain agents |
| Vercel AI SDK | A tool set for `generateText` / `streamText` that routes over your tools |
| OpenAI Agents | A function tool for the OpenAI Agents SDK |
| OpenClaw | The MCP gateway, or the TypeScript client |
| Python / CrewAI | A Python client and a CrewAI tool |
| Any MCP client | `toolrouter-mcp`, the MCP gateway ([[TypeScript SDK|TypeScript-SDK]]) |
| Anything else | The [[HTTP API|HTTP-API]] |

Every integration sends its name as the client (`X-ToolRouter-Client`), so the
dashboard's Analytics page shows tokens and cost saved per framework. All
figures are estimates; see [[Savings]].

Package names, versions and install lines are in each package's README;
check there, as these move faster than this page.
