import type { PricePoint } from "../coingecko/client.js";

export type Direction = "above" | "below";

export interface OpenCall {
  direction: Direction;
  targetPrice: number;
  calledAt: Date;
  deadline: Date;
}

export type Verdict =
  | { status: "open" }
  | { status: "hit"; at: Date; price: number; method: "live_price" | "ohlcv_confirmation" }
  | { status: "miss"; at: Date; price: number | null; method: "deadline" };

export function crosses(direction: Direction, price: number, target: number): boolean {
  return direction === "above" ? price >= target : price <= target;
}

/**
 * Decides a call from the latest live price.
 * A live price that crosses the target before the deadline is a hit.
 * Past the deadline, the caller must use `gradeAtDeadline` with history so a brief touch between checks still counts.
 */
export function gradeLive(call: OpenCall, livePrice: number, now: Date): Verdict {
  if (now <= call.deadline && crosses(call.direction, livePrice, call.targetPrice)) {
    return { status: "hit", at: now, price: livePrice, method: "live_price" };
  }
  return { status: "open" };
}

/**
 * Final decision once the deadline has passed. Looks for the first point between the call and the deadline
 * whose high (for "above") or low (for "below") reached the target. Points without high/low use their price.
 */
export function gradeAtDeadline(call: OpenCall, history: PricePoint[], lastKnownPrice: number | null): Verdict {
  const from = call.calledAt.getTime();
  const to = call.deadline.getTime();
  const window = history.filter((p) => p.t >= from - 60_000 && p.t <= to).sort((a, b) => a.t - b.t);
  for (const p of window) {
    const probe = call.direction === "above" ? (p.high ?? p.price) : (p.low ?? p.price);
    if (crosses(call.direction, probe, call.targetPrice)) {
      return { status: "hit", at: new Date(Math.max(p.t, from)), price: probe, method: "ohlcv_confirmation" };
    }
  }
  const last = window.length ? window[window.length - 1]!.price : lastKnownPrice;
  return { status: "miss", at: call.deadline, price: last, method: "deadline" };
}

/** Percentage move from the call price needed to reach the target. */
export function neededMovePct(priceAtCall: number, target: number): number {
  return ((target - priceAtCall) / priceAtCall) * 100;
}

/** Whether a call is meaningful: the target must be on the right side of the current price. */
export function validateDirection(direction: Direction, priceNow: number, target: number): string | null {
  if (direction === "above" && target <= priceNow) {
    return `the target is already at or below the current price`;
  }
  if (direction === "below" && target >= priceNow) {
    return `the target is already at or above the current price`;
  }
  return null;
}
