import { z } from "zod";
import { config } from "../config.js";

/**
 * Reads a free-text message and returns a structured call, or a question to ask back.
 * The LLM only extracts what the user wrote. It never supplies prices: those come from CoinGecko.
 */

export const ParsedCallSchema = z.object({
  is_call: z.boolean(),
  token_query: z.string().nullable(),
  direction: z.enum(["above", "below"]).nullable(),
  target_kind: z.enum(["price", "percent"]).nullable(),
  target_value: z.number().nullable(),
  deadline_iso: z.string().nullable(),
  clarify_question: z.string().nullable(),
});
export type ParsedCall = z.infer<typeof ParsedCallSchema>;

export type ParseResult =
  | { ok: true; call: { tokenQuery: string; direction: "above" | "below"; targetKind: "price" | "percent"; targetValue: number; deadline: Date } }
  | { ok: false; reason: "not_a_call" }
  | { ok: false; reason: "clarify"; question: string };

const JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    is_call: { type: "boolean", description: "True if the message predicts a token price reaching a level by a time." },
    token_query: { type: ["string", "null"], description: "Token ticker, name or Solana mint address exactly as written, without $." },
    direction: { type: ["string", "null"], enum: ["above", "below", null], description: "above if the price should rise to the target, below if it should fall to it." },
    target_kind: { type: ["string", "null"], enum: ["price", "percent", null], description: "price for an absolute USD price, percent for a move like +30% or 2x." },
    target_value: { type: ["number", "null"], description: "USD price, or signed percent change (2x = 100, -20% = -20)." },
    deadline_iso: { type: ["string", "null"], description: "Deadline as an ISO 8601 UTC timestamp, resolved against the current time." },
    clarify_question: { type: ["string", "null"], description: "One short question when the message is a call but the token, target or deadline is missing or ambiguous." },
  },
  required: ["is_call", "token_query", "direction", "target_kind", "target_value", "deadline_iso", "clarify_question"],
} as const;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Wednesday 2026-12-16, Thursday 2026-12-17, …" so the model never has to work out weekdays itself. */
export function nextDays(now: Date): string {
  const out: string[] = [];
  for (let i = 1; i <= 7; i++) {
    const d = new Date(now.getTime() + i * 86_400_000);
    out.push(`${WEEKDAYS[d.getUTCDay()]} ${d.toISOString().slice(0, 10)}`);
  }
  return out.join(", ");
}

function systemPrompt(now: Date): string {
  return [
    "You extract crypto price calls from chat messages for Callboard, which records and grades them.",
    `The current time is ${now.toISOString()} (UTC), a ${WEEKDAYS[now.getUTCDay()]}.`,
    `For reference, the next 7 days are: ${nextDays(now)}.`,
    "Rules:",
    "- Only extract what the message says. Never invent a token, target or deadline.",
    "- A call needs a token, a target (price or percent move) and a deadline. If any is missing or unclear, set clarify_question to one short question and leave the missing fields null.",
    "- Resolve relative deadlines against the current time: 'by Friday' means Friday 23:59 UTC this week (next week if today is Friday after that time); 'tomorrow' means 23:59 UTC tomorrow; 'in 2h' means now plus 2 hours; 'end of month' means the last day 23:59 UTC.",
    "- 'to $3', 'hits 3', 'reaches $3' -> target_kind price. '+30%', '2x' (=100), 'drops 20%' (=-20) -> target_kind percent.",
    "- direction is 'above' for price going up to the target and 'below' for down to it. For percent targets, positive means above and negative means below.",
    "- If the message is not a price call at all (chat, a question, a joke), set is_call false and everything else null.",
  ].join("\n");
}

async function callAnthropic(text: string, now: Date): Promise<unknown> {
  const c = config();
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": c.ANTHROPIC_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: c.ANTHROPIC_MODEL!,
      max_tokens: 400,
      system: systemPrompt(now),
      tools: [{ name: "record_call", description: "Return the extracted call.", input_schema: JSON_SCHEMA }],
      tool_choice: { type: "tool", name: "record_call" },
      messages: [{ role: "user", content: text }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { content: Array<{ type: string; input?: unknown }> };
  const tool = body.content.find((b) => b.type === "tool_use");
  if (!tool) throw new Error("Anthropic returned no tool_use block");
  return tool.input;
}

async function callOpenAI(text: string, now: Date): Promise<unknown> {
  const c = config();
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${c.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: c.OPENAI_MODEL,
      messages: [
        { role: "system", content: systemPrompt(now) },
        { role: "user", content: text },
      ],
      response_format: { type: "json_schema", json_schema: { name: "record_call", strict: true, schema: JSON_SCHEMA } },
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { choices: Array<{ message: { content: string } }> };
  return JSON.parse(body.choices[0]!.message.content);
}

/** Validates raw model output and turns it into a ParseResult. Exported for tests. */
export function interpret(raw: unknown): ParseResult {
  const parsed = ParsedCallSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "clarify", question: "I couldn't read that call. Try: “SOL above $300 by Friday”." };
  const p = parsed.data;
  if (!p.is_call) return { ok: false, reason: "not_a_call" };
  if (p.clarify_question) return { ok: false, reason: "clarify", question: p.clarify_question };
  if (!p.token_query) return { ok: false, reason: "clarify", question: "Which token is this call for?" };
  if (p.target_value === null || !p.target_kind) return { ok: false, reason: "clarify", question: "What price target are you calling?" };
  if (!p.deadline_iso) return { ok: false, reason: "clarify", question: "By when? For example “by Friday” or “in 24h”." };
  const deadline = new Date(p.deadline_iso);
  if (Number.isNaN(deadline.getTime())) return { ok: false, reason: "clarify", question: "By when? For example “by Friday” or “in 24h”." };
  let direction = p.direction;
  if (p.target_kind === "percent") direction = p.target_value >= 0 ? "above" : "below";
  if (!direction) return { ok: false, reason: "clarify", question: "Is the price going up to that target or down to it?" };
  if (p.target_kind === "price" && p.target_value <= 0) return { ok: false, reason: "clarify", question: "The target price has to be above zero." };
  return {
    ok: true,
    call: { tokenQuery: p.token_query.replace(/^\$/, "").trim(), direction, targetKind: p.target_kind, targetValue: p.target_value, deadline },
  };
}

export async function parseCall(text: string, now = new Date()): Promise<ParseResult> {
  const raw = config().LLM_PROVIDER === "anthropic" ? await callAnthropic(text, now) : await callOpenAI(text, now);
  return interpret(raw);
}
