import { createHash } from "node:crypto";
import { config } from "../config.js";
import { currentPrice, resolveToken, type TokenCandidate } from "../coingecko/client.js";
import { validateDirection } from "../domain/grading.js";
import { parseCall } from "../llm/parseCall.js";
import { writeMemo } from "../solana/memo.js";
import * as repo from "../db/repo.js";
import type { CallRow, PendingPayload } from "../db/repo.js";

export type PrepareOutcome =
  | { kind: "not_a_call" }
  | { kind: "clarify"; question: string }
  | { kind: "rejected"; reason: string }
  | { kind: "pending"; payload: PendingPayload };

function hashUser(tgUserId: number): string {
  return createHash("sha256").update(`callboard:${tgUserId}`).digest("hex").slice(0, 16);
}

/** Turns a target given as a percent move into a USD price. */
export function targetFromKind(kind: "price" | "percent", value: number, priceNow: number): number {
  return kind === "price" ? value : priceNow * (1 + value / 100);
}

/** Checks deadline bounds. Returns a reason string when the deadline is not allowed. */
export function checkDeadline(deadline: Date, now: Date): string | null {
  const c = config();
  const minMs = c.MIN_CALL_MINUTES * 60_000;
  const maxMs = c.MAX_CALL_DAYS * 86_400_000;
  if (deadline.getTime() - now.getTime() < minMs) return `the deadline must be at least ${c.MIN_CALL_MINUTES} minutes away`;
  if (deadline.getTime() - now.getTime() > maxMs) return `the deadline can be at most ${c.MAX_CALL_DAYS} days away`;
  return null;
}

async function priceCandidate(candidates: TokenCandidate[], chosen: number, base: Omit<PendingPayload, "chosen" | "candidates" | "targetPrice" | "priceAtCall" | "priceSourceAt">, now: Date): Promise<PrepareOutcome> {
  const token = candidates[chosen]!;
  const price = await currentPrice(token);
  if (price === null || price <= 0) return { kind: "rejected", reason: `CoinGecko has no current price for ${token.symbol}` };
  const target = targetFromKind(base.targetKind, base.targetValue, price);
  const dirProblem = validateDirection(base.direction, price, target);
  if (dirProblem) return { kind: "rejected", reason: `${dirProblem} (${token.symbol} is at $${price} now)` };
  return {
    kind: "pending",
    payload: {
      ...base,
      chosen,
      candidates: candidates.map((c) => ({ kind: c.kind, ref: c.ref, symbol: c.symbol, name: c.name, poolAddress: c.poolAddress })),
      targetPrice: target,
      priceAtCall: price,
      priceSourceAt: now.toISOString(),
    },
  };
}

/**
 * Step 1: read the message, find the token, price it and build a call for the user to confirm.
 * Nothing is written onchain until the user confirms.
 */
export async function prepare(input: { text: string; tgUserId: number; replyToMessageId: number }, now = new Date()): Promise<PrepareOutcome> {
  const caller = await repo.findCallerByTgId(input.tgUserId);
  if (caller) {
    const n = await repo.countCallsSince(caller.id, new Date(now.getTime() - 3_600_000));
    if (n >= config().MAX_CALLS_PER_USER_PER_HOUR) return { kind: "rejected", reason: "you've reached the limit of calls per hour. Try again later" };
  }

  const parsed = await parseCall(input.text, now);
  if (!parsed.ok) return parsed.reason === "not_a_call" ? { kind: "not_a_call" } : { kind: "clarify", question: parsed.question };
  const { tokenQuery, direction, targetKind, targetValue, deadline } = parsed.call;

  const deadlineProblem = checkDeadline(deadline, now);
  if (deadlineProblem) return { kind: "rejected", reason: deadlineProblem };

  const candidates = await resolveToken(tokenQuery);
  if (candidates.length === 0) return { kind: "rejected", reason: `I couldn't find “${tokenQuery}” on CoinGecko. Try the ticker or the Solana mint address` };

  return priceCandidate(
    candidates,
    0,
    { rawText: input.text, direction, deadline: deadline.toISOString(), targetKind, targetValue, replyToMessageId: input.replyToMessageId },
    now,
  );
}

/** Re-prices a pending call after the user picks a different matching token. */
export async function switchCandidate(payload: PendingPayload, index: number, now = new Date()): Promise<PrepareOutcome> {
  if (index < 0 || index >= payload.candidates.length) return { kind: "rejected", reason: "that option is no longer available" };
  const { chosen: _c, candidates, targetPrice: _t, priceAtCall: _p, priceSourceAt: _s, ...base } = payload;
  return priceCandidate(candidates as TokenCandidate[], index, base, now);
}

export type ConfirmOutcome =
  | { kind: "recorded"; call: CallRow }
  | { kind: "expired" }
  | { kind: "not_owner" }
  | { kind: "already_taken" }
  | { kind: "failed"; reason: string };

/**
 * Step 2: the user tapped Confirm. Store the call, write the memo onchain, and return the stored row.
 * If the memo cannot be written, the call is deleted so the board only ever shows calls with a receipt.
 */
export async function confirm(input: {
  pendingId: string;
  tgUserId: number;
  username?: string;
  displayName: string;
}): Promise<ConfirmOutcome> {
  const pending = await repo.getPending(input.pendingId);
  if (!pending) return { kind: "already_taken" };
  if (pending.tg_user_id !== input.tgUserId) return { kind: "not_owner" };
  if (pending.expired) {
    await repo.takePending(input.pendingId);
    return { kind: "expired" };
  }
  if (!(await repo.takePending(input.pendingId))) return { kind: "already_taken" };

  const p = pending.payload;
  const token = p.candidates[p.chosen]!;
  const now = new Date();
  const deadline = new Date(p.deadline);
  const problem = checkDeadline(deadline, now);
  if (problem) return { kind: "failed", reason: problem };

  const caller = await repo.upsertCaller({ tgUserId: input.tgUserId, username: input.username, displayName: input.displayName });
  const call = await repo.insertCall({
    callerId: caller.id,
    chatId: pending.chat_id,
    messageId: p.replyToMessageId,
    rawText: p.rawText,
    tokenKind: token.kind,
    tokenRef: token.ref,
    poolAddress: token.poolAddress,
    symbol: token.symbol,
    name: token.name,
    direction: p.direction,
    targetPrice: p.targetPrice,
    deadline,
    priceAtCall: p.priceAtCall,
    priceSourceAt: new Date(p.priceSourceAt),
  });

  try {
    const sig = await writeMemo({
      app: "callboard",
      v: 1,
      kind: "call",
      id: call.id,
      by: hashUser(input.tgUserId),
      tok: token.ref,
      sym: token.symbol,
      dir: p.direction,
      tgt: Number(p.targetPrice.toPrecision(10)),
      p0: Number(p.priceAtCall.toPrecision(10)),
      p0t: Math.floor(new Date(p.priceSourceAt).getTime() / 1000),
      dl: Math.floor(deadline.getTime() / 1000),
    });
    await repo.setMemoSignature(call.id, sig);
    return { kind: "recorded", call: { ...call, memo_signature: sig } };
  } catch (e) {
    await repo.deleteCall(call.id);
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[confirm] memo failed", msg);
    return { kind: "failed", reason: "the onchain receipt could not be written. Nothing was recorded; please try again" };
  }
}
