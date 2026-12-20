#!/usr/bin/env node
// A dependency-free demo MCP server (stdio, newline-delimited JSON-RPC) with a
// dozen tools across a tracker, mail and a calendar, so the gateway has a real
// catalog to hide and the savings line has something to count. Data is fake and
// in memory. Used by the integration smoke tests and the real-app runs.
import { createInterface } from "node:readline";

const str = (description) => ({ type: "string", description });
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const REPO = str("Repository as owner/name, for example acme/web.");

const TOOLS = [
  ["tracker_list_issues", "List issues in a repository, newest first. Filter by state (open, closed, all), assignee login and label. Returns id, title, state, assignee and labels for each issue, up to the limit.", obj({ repo: REPO, state: { type: "string", enum: ["open", "closed", "all"] }, assignee: str("GitHub-style login, or @me."), label: str("Only issues with this label."), limit: { type: "integer", minimum: 1, maximum: 100 } }, ["repo"]), true],
  ["tracker_get_issue", "Get one issue by number, including its body, comments, assignee, labels and timeline.", obj({ repo: REPO, number: { type: "integer" } }, ["repo", "number"]), true],
  ["tracker_search_issues", "Full-text search over issue titles and bodies across the repositories the user can read.", obj({ query: str("Search text."), repo: REPO, limit: { type: "integer" } }, ["query"]), true],
  ["tracker_create_issue", "Create a new issue with a title, optional body, labels and assignee. Returns the new issue number.", obj({ repo: REPO, title: str("Issue title."), body: str("Markdown body."), labels: { type: "array", items: { type: "string" } }, assignee: str("Login to assign.") }, ["repo", "title"]), false],
  ["tracker_update_issue", "Update an issue: change its title, body, state (open or closed), labels or assignee.", obj({ repo: REPO, number: { type: "integer" }, title: str("New title."), state: { type: "string", enum: ["open", "closed"] }, labels: { type: "array", items: { type: "string" } } }, ["repo", "number"]), false],
  ["tracker_add_comment", "Add a comment to an issue or pull request.", obj({ repo: REPO, number: { type: "integer" }, body: str("Markdown comment.") }, ["repo", "number", "body"]), false],
  ["mail_search", "Search the user's mailbox. Supports from:, to:, subject:, label: and date filters in the query. Returns sender, subject, date and a snippet for each message.", obj({ query: str("Mail search query."), limit: { type: "integer" } }, ["query"]), true],
  ["mail_send", "Send an email from the user's account. Needs a recipient address, a subject and a plain-text body.", obj({ to: str("Recipient email address."), subject: str("Subject line."), body: str("Plain-text body."), cc: { type: "array", items: { type: "string" } } }, ["to", "subject", "body"]), false],
  ["mail_list_labels", "List the mailbox's labels with their unread counts.", obj({}), true],
  ["calendar_list_events", "List calendar events between two ISO dates, with title, time, attendees and location.", obj({ from: str("ISO date or datetime."), to: str("ISO date or datetime."), calendar: str("Calendar id; default primary.") }, ["from", "to"]), true],
  ["calendar_create_event", "Create a calendar event with a title, start, end and optional attendees and location.", obj({ title: str("Event title."), start: str("ISO datetime."), end: str("ISO datetime."), attendees: { type: "array", items: { type: "string" } }, location: str("Where.") }, ["title", "start", "end"]), false],
  ["weather_forecast", "Daily weather forecast for a city: high, low, conditions and chance of rain for up to 7 days.", obj({ city: str("City name."), days: { type: "integer", minimum: 1, maximum: 7 } }, ["city"]), true],
];

const ISSUES = [
  { number: 41, title: "Checkout button misaligned on mobile", state: "open", assignee: "me", labels: ["bug", "ui"] },
  { number: 38, title: "Add dark mode to the settings page", state: "open", assignee: "me", labels: ["feature"] },
  { number: 35, title: "Upgrade to Node 24", state: "closed", assignee: "sam", labels: ["chore"] },
];

function call(name, a) {
  switch (name) {
    case "tracker_list_issues": {
      const rows = ISSUES.filter((i) => (a.state && a.state !== "all" ? i.state === a.state : true) && (!a.assignee || a.assignee === "@me" ? true : i.assignee === a.assignee));
      return `Issues in ${a.repo}:\n` + rows.map((i) => `#${i.number} [${i.state}] ${i.title} (${i.labels.join(", ")}) @${i.assignee}`).join("\n");
    }
    case "tracker_get_issue": return JSON.stringify(ISSUES.find((i) => i.number === a.number) ?? { error: "not found" });
    case "tracker_create_issue": return `Created issue #42 in ${a.repo}: ${a.title}`;
    case "mail_send": return `DEMO: would send to ${a.to}: ${a.subject}`;
    case "weather_forecast": return `${a.city}: 14C / 7C, light rain, 40% chance of rain`;
    default: return `demo ${name} ok ${JSON.stringify(a)}`;
  }
}

const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { return; }
  if (m.id === undefined) return; // notifications
  if (m.method === "initialize")
    return send({ id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "demo", version: "1.0.0" } } });
  if (m.method === "tools/list")
    return send({ id: m.id, result: { tools: TOOLS.map(([name, description, inputSchema, ro]) => ({ name, description, inputSchema, annotations: { readOnlyHint: ro } })) } });
  if (m.method === "tools/call") {
    const t = TOOLS.find(([n]) => n === m.params?.name);
    if (!t) return send({ id: m.id, error: { code: -32602, message: `unknown tool ${m.params?.name}` } });
    return send({ id: m.id, result: { content: [{ type: "text", text: call(t[0], m.params.arguments ?? {}) }] } });
  }
  if (m.method === "ping") return send({ id: m.id, result: {} });
  send({ id: m.id, error: { code: -32601, message: "method not found" } });
});
