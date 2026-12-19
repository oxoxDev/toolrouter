/**
 * Wire types of the tool router's HTTP API: the router server's `/v1` (served
 * at https://toolrouter.tinyhumans.ai/api) and Portal's `/api/router`, which
 * share their shapes. Field names are the
 * server's JSON names (snake_case), so a value can go to or come from the API
 * without mapping.
 */

/** JSON Schema for a tool's arguments (an object schema). */
export type JsonSchema = Record<string, unknown>;

/** A tool as the router sees it: what it does and what arguments it takes. */
export interface Tool {
  /** Unique within a session; 1-128 characters of `[a-zA-Z0-9_.:-]`. */
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  parameters?: JsonSchema;
  /** The app or service the tool belongs to (e.g. `gmail`). Inferred from the name when absent. */
  integration?: string;
  /** `read` or `write`. Writes get a stricter confidence cutoff. Inferred from the name when absent. */
  kind?: "read" | "write";
  /** Never returned as a direct `call`, only as an agent seed tool. */
  agent_only?: boolean;
  /** Always offered to the router, whatever the shortlist says. */
  always_offered?: boolean;
}

/** Narrows the tools a request may use. Entries match exactly, or by prefix when they end in `*`. */
export interface Scope {
  integrations?: string[];
  allow?: string[];
  deny?: string[];
}

export interface RouteOptions {
  /** Shortlist size the router decides over. */
  k?: number;
  /** A server-defined routing backend name. The server picks when absent. */
  backend?: string;
  /** Include the router's trace in the answer. */
  explain?: boolean;
}

export interface RouteRequest {
  /** What to do, in plain words. At most 8 KB. */
  task: string;
  /** Recent conversation or other text that helps fill arguments. */
  context?: string;
  /** The user's local time as RFC 3339, for "tomorrow", "next week" and the like. */
  now?: string;
  scope?: Scope;
  options?: RouteOptions;
}

/** One model call a request paid for. */
export interface UsageCall {
  role: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost: number;
  ms: number;
  hedged?: boolean;
  error?: string;
  cost_source?: string;
}

/**
 * What a request spent. Every body carries one, errors included. The router server reports model
 * cost (`cost_usd`, `calls`); Portal reports what it charged the account (`charged_micros`, in
 * micro-USDC) instead.
 */
export interface Usage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  /** Router server: model cost in USD. */
  cost_usd?: number;
  unpriced?: string[];
  calls?: UsageCall[];
  /** Portal: what this call was charged, in micro-USDC. */
  charged_micros?: number;
}

/**
 * The router's answer.
 * - `call`: run `tool` with `args`.
 * - `clarify`: the tool is clear but a required argument is missing; ask `question`.
 * - `agent`: no single call does it; hand the task to an agent seeded with `tools`.
 */
export interface Decision {
  decision: "call" | "clarify" | "agent";
  tool?: string;
  args?: Record<string, unknown>;
  /** Argument names stated in the task. */
  given?: string[];
  /** Argument names the router inferred. */
  inferred?: string[];
  /** Required argument names it could not fill (`clarify`). */
  missing?: string[];
  question?: string;
  confidence: number;
  cutoff?: number;
  kind?: "read" | "write";
  integration?: string;
  needs?: string[];
  /** Seed tools for an `agent` hand-off (up to 6). */
  tools?: string[];
  /** True when model trouble forced an `agent` answer. */
  degraded?: boolean;
  reason?: string;
  backend: string;
  route_id: string;
  /** Milliseconds per stage. */
  ms?: Record<string, number>;
  trace?: unknown;
  usage?: Usage;
}

export interface CreateSessionRequest {
  tools: Tool[];
  metadata?: Record<string, string>;
  ttl_seconds?: number;
}

export interface SessionCreated {
  session_id: string;
  fingerprint: string;
  /** Number of tools in the session. */
  tools: number;
  /** Tools already cached server-side (not embedded again). */
  reused: number;
  added: number;
  created_at: string;
  expires_at: string;
  usage?: Usage;
}

export interface SessionInfo {
  session_id: string;
  fingerprint: string;
  metadata?: Record<string, string>;
  tool_count: number;
  tools: string[];
  integrations?: Record<string, number>;
  kinds?: Record<string, number>;
  created_at: string;
  expires_at: string;
  usage?: Usage;
}

export interface SessionTools {
  session_id: string;
  fingerprint: string;
  tools: Array<{ hash: string; tool: Tool }>;
  usage?: Usage;
}

export interface ShortlistRequest {
  task: string;
  k?: number;
  scope?: Scope;
}

export interface ScoredTool {
  name: string;
  integration: string;
  description: string;
  score: number;
  bm25: number;
  vector: number;
}

export interface Shortlist {
  session_id: string;
  tools: ScoredTool[];
  usage?: Usage;
}

export interface RouteRecord {
  id: string;
  session_id: string;
  request: RouteRequest;
  shortlist: ScoredTool[];
  decision: Decision;
  usage: Usage;
  created_at: string;
}
