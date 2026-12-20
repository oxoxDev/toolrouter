/**
 * Helpers for the live end-to-end tests (`LIVE=1`): a real router (`TOOLROUTER_URL`, `TOOLROUTER_API_KEY`)
 * and a real cheap model through OpenRouter (`OPENROUTER_API_KEY`).
 */
import { appendFileSync } from "node:fs";

export const LIVE = !!process.env.LIVE;
export const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
/** Cheap tool-calling model; override with `LIVE_MODEL`. */
export const LIVE_MODEL = process.env.LIVE_MODEL || "openai/gpt-4o-mini";
export const LIVE_TASK = "What's the weather in Paris right now?";
export const LIVE_SYSTEM =
  "You are an assistant. Use route_task to do anything with the user's tools: describe the task in plain words with every detail. Then answer briefly.";

export function openrouterKey(): string {
  const k = process.env.OPENROUTER_API_KEY;
  if (!k) throw new Error("OPENROUTER_API_KEY is not set");
  return k;
}

/** Router connection options from the environment (the real hosted router unless `TOOLROUTER_URL` says otherwise). */
export function liveRouterOptions() {
  if (!process.env.TOOLROUTER_API_KEY) throw new Error("TOOLROUTER_API_KEY is not set");
  return { apiKey: process.env.TOOLROUTER_API_KEY, baseUrl: process.env.TOOLROUTER_URL };
}

export interface LiveReport {
  framework: string;
  model: string;
  answer: string;
  toolsRun: string[];
  routes: number;
  tokensSaved: number;
  costSavedUsd: number;
  contextTokens: number;
  ms: number;
}

/** Print one live result and append it to `LIVE_LOG` (a file outside the repo) when set. */
export function reportLive(r: LiveReport): void {
  const line = JSON.stringify(r);
  console.log(`LIVE ${line}`);
  if (process.env.LIVE_LOG) appendFileSync(process.env.LIVE_LOG, line + "\n");
}
