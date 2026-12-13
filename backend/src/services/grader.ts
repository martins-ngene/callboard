import { coinPrices, priceHistory, solanaTokenPrices } from "../coingecko/client.js";
import { gradeAtDeadline, gradeLive, type Verdict } from "../domain/grading.js";
import * as repo from "../db/repo.js";
import type { CallRow } from "../db/repo.js";
import { writeMemo } from "../solana/memo.js";

export type ResolvedVerdict = Exclude<Verdict, { status: "open" }>;
export type OnResolved = (call: CallRow, verdict: ResolvedVerdict) => Promise<void>;

function lookup(prices: Record<string, number>, ref: string): number | undefined {
  if (prices[ref] !== undefined) return prices[ref];
  const k = Object.keys(prices).find((x) => x.toLowerCase() === ref.toLowerCase());
  return k ? prices[k] : undefined;
}

/**
 * One grading pass over every open call:
 *  1. Batch-fetch live prices (one request per 100 coins / 30 mints).
 *  2. Before the deadline, a live price that crosses the target is a hit.
 *  3. After the deadline, check price history (OHLCV highs/lows for onchain tokens) for a touch; otherwise a miss.
 *  4. Write a result memo that points at the call's memo, then notify.
 */
export async function gradeOnce(onResolved: OnResolved, now = new Date()): Promise<{ checked: number; resolved: number }> {
  const open = await repo.openCalls();
  if (open.length === 0) return { checked: 0, resolved: 0 };

  const coinIds = [...new Set(open.filter((c) => c.token_kind === "coin").map((c) => c.token_ref))];
  const mints = [...new Set(open.filter((c) => c.token_kind === "onchain").map((c) => c.token_ref))];
  const [coinPx, mintPx] = await Promise.all([
    coinPrices(coinIds).catch((e) => (console.error("[grader] coin prices", e.message), {} as Record<string, number>)),
    solanaTokenPrices(mints).catch((e) => (console.error("[grader] onchain prices", e.message), {} as Record<string, number>)),
  ]);

  let resolved = 0;
  for (const call of open) {
    try {
      const live = lookup(call.token_kind === "coin" ? coinPx : mintPx, call.token_ref);
      if (live !== undefined) await repo.touchCall(call.id, live);

      const spec = {
        direction: call.direction,
        targetPrice: call.target_price,
        calledAt: new Date(call.called_at),
        deadline: new Date(call.deadline),
      };

      let verdict: Verdict = { status: "open" };
      if (now <= spec.deadline) {
        if (live !== undefined) verdict = gradeLive(spec, live, now);
      } else {
        const history = await priceHistory(
          { kind: call.token_kind, ref: call.token_ref, poolAddress: call.pool_address },
          spec.calledAt.getTime(),
          spec.deadline.getTime(),
        );
        verdict = gradeAtDeadline(spec, history, live ?? call.last_price);
      }

      if (verdict.status === "open") continue;
      if (!(await repo.resolveCall(call.id, verdict))) continue; // someone else resolved it
      resolved++;

      try {
        const sig = await writeMemo({
          app: "callboard",
          v: 1,
          kind: "result",
          id: call.id,
          call_tx: call.memo_signature!,
          res: verdict.status,
          px: verdict.price === null ? null : Number(verdict.price.toPrecision(10)),
          at: Math.floor(verdict.at.getTime() / 1000),
          m: verdict.method,
        });
        await repo.setResultSignature(call.id, sig);
        call.result_signature = sig;
      } catch (e) {
        console.error("[grader] result memo failed", call.id, e instanceof Error ? e.message : e);
      }

      await onResolved(call, verdict).catch((e) => console.error("[grader] notify failed", call.id, e?.message ?? e));
    } catch (e) {
      console.error("[grader] call", call.id, e instanceof Error ? e.message : e);
    }
  }
  return { checked: open.length, resolved };
}

/** Runs gradeOnce on an interval, never overlapping. */
export function startGrader(intervalSeconds: number, onResolved: OnResolved): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await gradeOnce(onResolved);
      if (r.resolved) console.log(`[grader] checked ${r.checked}, resolved ${r.resolved}`);
      await repo.purgeExpiredPending();
    } catch (e) {
      console.error("[grader] tick failed", e instanceof Error ? e.message : e);
    } finally {
      running = false;
    }
  };
  const t = setInterval(tick, intervalSeconds * 1000);
  void tick();
  return () => clearInterval(t);
}
