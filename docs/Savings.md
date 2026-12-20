# Savings: how we estimate tokens and cost saved

Every savings figure on the site, in the dashboard, the SDK, the CLI and the
Claude Code plugin is an **estimate**, labelled "est.". This page is the
method.

## What is saved

Without the router, the frontier model (your own agent model, e.g. Claude)
carries every tool definition in its prompt and reads it on each call of a
tool turn: once to pick the tool, again to read the result. With the router,
those definitions leave the prompt and a few small router tools take their
place.

## Formula

For one routed request:

```text
context_tokens      tokens of the tool definitions kept out of the prompt
replacement_tokens  tokens of the router tools that replace them (default 800)
frontier_reads      frontier calls per task that would read them (default 2)
input_usd_per_mtok  the frontier model's input price (default 3.00, Sonnet-class list)

tokens_saved   = max(0, context_tokens - replacement_tokens) * frontier_reads
cost_saved_usd = tokens_saved * input_usd_per_mtok / 1e6          (gross)
net_saved_usd  = cost_saved_usd - router_cost_usd                 (what we charged)
```

## What counts

Only `call` and `clarify` decisions count. An `agent` decision (the router
handed the task back) counts zero: conservative by design. Output tokens and
accuracy are not counted.

## Who supplies the inputs

1. **The client** (preferred, `basis: "client"`): the SDK and the MCP gateway
   know exactly which tool definitions they keep out of the model's context.
   They send them in the route request's `baseline`.
2. **The server** (fallback, `basis: "estimated"`): when the request carries no
   `context_tokens`, the router estimates it from the session's tool catalog:
   the JSON of each tool's name, description and input schema, 4 characters
   per token. Defaults fill the rest.

Inputs are clamped: `context_tokens` 0–2,000,000; `replacement_tokens`
0–200,000; `frontier_reads` 1–10; `input_usd_per_mtok` 0–100.

## In the dashboard

- **Tokens saved**: `tokens_saved`, summed.
- **Cost saved (net, est.)**: `net_saved_usd`, summed: the gross saving minus
  what the router charged.
- **Savings rate**: `tokens_saved / baseline_tokens`, where `baseline_tokens`
  is what the frontier would have read (`context_tokens * frontier_reads`,
  summed).
- **Router spend**: the model cost the router charged ([[Billing]]).

The request shapes are in [[HTTP API|HTTP-API]].
