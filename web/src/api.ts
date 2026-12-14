import { cache } from "react";
import { connection } from "next/server";
export type Attribution = { text: string; url: string };

export type Token = {
  kind: "coin" | "onchain"; // listed CoinGecko coin, or Solana token found onchain
  ref: string; // CoinGecko coin id, or Solana mint address
  symbol: string;
  name: string;
  poolAddress: string | null; // onchain tokens only
};

export type Receipt = { signature: string; url: string } | null; // url = Solana Explorer (devnet)

export type Call = {
  id: string;
  caller?: { username: string | null; displayName: string };
  token: Token;
  direction: "above" | "below";
  targetPrice: number; // USD
  priceAtCall: number; // USD, from CoinGecko
  priceSourceAt: string; // ISO time the price was fetched
  neededMovePct: number; // e.g. 24.4 or -20
  calledAt: string; // ISO
  deadline: string; // ISO
  status: "open" | "hit" | "miss";
  resolvedAt: string | null;
  resolvePrice: number | null;
  resolveMethod: "live_price" | "ohlcv_confirmation" | "deadline" | null;
  lastPrice: number | null; // latest price seen by the grader
  lastCheckedAt: string | null;
  rawText: string; // what the caller typed
  receipts: { call: Receipt; result: Receipt };
};

export type CallerStats = {
  username: string | null;
  displayName: string;
  total: number;
  open: number;
  hits: number;
  misses: number;
  hitRate: number | null; // 0..1 over resolved calls; null if none resolved
  avgMovePct: number | null;
};

export type PricePoint = {
  t: number;
  price: number;
  high?: number;
  low?: number;
}; // t = unix ms

type Responses = {
  leaderboard: {
    minResolved: number;
    callers: (CallerStats & { rank: number })[];
  };
  "leaderboard?min=0": {
    minResolved: number;
    callers: (CallerStats & { rank: number })[];
  };
  "calls?limit=100": { calls: Call[] };
  meta: {
    cluster: string;
    agentWallet: { address: string; url: string };
    grading: { intervalSeconds: number; method: string };
    leaderboardMinResolved: number;
  };
} & Record<`callers/${string}`, { caller: CallerStats; calls: Call[] }> &
  Record<`calls/${string}`, { call: Call; series: PricePoint[] }>;

export async function read<K extends keyof Responses>(
  path: K,
): Promise<(Responses[K] & { attribution: Attribution }) | null | undefined> {
  await connection();
  const base =
    process.env.API_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:8080";
  try {
    const response = await fetch(`${base}/v1/${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) return null;
    if (response.ok) return await response.json();
  } catch (error) {
    console.error("Callboard API unavailable", path, error);
  }
  return undefined;
}

export const proof = cache(async function proof(id: string) {
  if (!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) return null;
  return read(`calls/${id}`);
});

// Use the same clock for all server-rendered timers in this request.
export const requestTime = cache(() => Date.now());
