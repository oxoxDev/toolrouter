---
name: toolrouter
description: Use when the user asks for an action on one of their connected services (email, calendar, issues, CRM, chat, files, any MCP server behind the toolrouter gateway) and the toolrouter MCP tools (route_task, find_tools, call_tool) are available. Covers how to phrase a task, and what to do with each kind of answer.
---

# Using the tool router

The `toolrouter` MCP server stands in for the user's other MCP servers. Their
tools are not in your context; the router picks one for you. `route_task`'s
description, and a note at session start, name the services behind it. A
service listed there is available even though none of its tools are loaded.

## One action → `route_task`

Call `route_task` with **one self-contained task in plain words**, including
every value it needs: names, ids, repositories, dates. Resolve "this", "him"
or "the last one" from the conversation first, or pass the relevant facts in
`context`.

- Good: `list open PRs in acme/web assigned to me`
- Good: `email bob@acme.com that the deck is ready`
- Bad: `do the thing from before` (no values)
- Bad: `find the PR and comment on it` (two steps: route each step separately)

## Reading the answer

- **Result** (`Routed to <tool> … Result:`): the read ran. Use the result.
- **Proposed call**: a write that was not run. If the user clearly asked for
  exactly this, run it with `call_tool` using the given name and arguments
  unchanged; if an argument was inferred or anything is uncertain, confirm with
  the user first.
- **clarify**: a required value is missing. Ask the user the question; do not
  guess.
- **agent**: no single call does it. Work through it step by step: use the
  suggested tools (their schemas are included) with `call_tool`, and
  `find_tools` to search for others.

## Errors

If the router is unreachable or no tools are configured, say so and point the
user at `/toolrouter:setup`. Do not invent tool names: only use names that
`route_task` or `find_tools` returned.
