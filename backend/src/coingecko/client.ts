import { config } from "../config.js";

/**
 * Thin CoinGecko client. Every function returns plain data plus nothing else;
 * callers decide what to store. Paths follow the CoinGecko v3 REST docs:
 *   https://docs.coingecko.com/reference/introduction
 * Confirm field names against the docs if a response looks different.
 */

const SOLANA = "solana";

function baseUrl(): string {
  return config().COINGECKO_API_TIER === "pro"
    ? "https://pro-api.coingecko.com/api/v3"
    : "https://api.coingecko.com/api/v3";
}

function authHeader(): Record<string, string> {
  const c = config();
  return c.COINGECKO_API_TIER === "pro"
    ? { "x-cg-pro-api-key": c.COINGECKO_API_KEY }
    : { "x-cg-demo-api-key": c.COINGECKO_API_KEY };
}

// Small in-memory cache so the bot, grader and API don't hammer the same endpoint.
const cache = new Map<string, { at: number; value: unknown }>();

export class CoinGeckoError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

async function get<T>(path: string, params: Record<string, string | number | undefined> = {}, ttlMs = 30_000): Promise<T> {
  const url = new URL(baseUrl() + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  const key = url.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;

  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { accept: "application/json", ...authHeader() } });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new CoinGeckoError(`CoinGecko ${res.status} on ${path}: ${body.slice(0, 200)}`, res.status);
    }
    const value = (await res.json()) as T;
    cache.set(key, { at: Date.now(), value });
    return value;
  }
  throw new CoinGeckoError(`CoinGecko rate limited on ${path}`, 429);
}

// ---------- Types we hand back ----------

export interface TokenCandidate {
  kind: "coin" | "onchain";
  /** CoinGecko coin id for kind=coin, Solana mint address for kind=onchain */
  ref: string;
  symbol: string;
  name: string;
  /** Main pool, onchain tokens only */
  poolAddress?: string;
  marketCapRank?: number | null;
}

export interface PricePoint {
  /** Unix ms */
  t: number;
  price: number;
  /** Candle high/low where available (onchain OHLCV) */
  high?: number;
  low?: number;
}

// ---------- Search & resolution ----------

const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function looksLikeSolanaAddress(s: string): boolean {
  return BASE58_ADDRESS.test(s.trim());
}

/** /search: listed coins matching a name or ticker. */
export async function searchCoins(query: string): Promise<TokenCandidate[]> {
  const r = await get<{ coins: Array<{ id: string; symbol: string; name: string; market_cap_rank: number | null }> }>(
    "/search",
    { query },
    5 * 60_000,
  );
  return (r.coins ?? []).map((c) => ({
    kind: "coin" as const,
    ref: c.id,
    symbol: c.symbol.toUpperCase(),
    name: c.name,
    marketCapRank: c.market_cap_rank,
  }));
}

interface OnchainPool {
  attributes: { address: string; name: string; reserve_in_usd?: string };
  relationships?: { base_token?: { data?: { id: string } } };
}

/** /onchain/search/pools on Solana: long-tail tokens that are not listed coins. */
export async function searchSolanaPools(query: string): Promise<TokenCandidate[]> {
  const r = await get<{ data: OnchainPool[]; included?: Array<{ id: string; attributes: { address: string; symbol: string; name: string } }> }>(
    "/onchain/search/pools",
    { query, network: SOLANA, include: "base_token" },
    5 * 60_000,
  );
  const tokens = new Map((r.included ?? []).map((t) => [t.id, t.attributes]));
  const seen = new Set<string>();
  const out: TokenCandidate[] = [];
  for (const p of r.data ?? []) {
    const baseId = p.relationships?.base_token?.data?.id;
    const base = baseId ? tokens.get(baseId) : undefined;
    const mint = base?.address ?? baseId?.replace(/^solana_/, "");
    if (!mint || seen.has(mint)) continue;
    seen.add(mint);
    out.push({
      kind: "onchain",
      ref: mint,
      symbol: (base?.symbol ?? p.attributes.name.split("/")[0]?.trim() ?? "?").toUpperCase(),
      name: base?.name ?? p.attributes.name,
      poolAddress: p.attributes.address,
    });
  }
  return out;
}

/** Token info for a Solana mint, plus its top pool. */
export async function solanaTokenByAddress(mint: string): Promise<TokenCandidate | null> {
  try {
    const info = await get<{ data: { attributes: { address: string; symbol: string; name: string } } }>(
      `/onchain/networks/${SOLANA}/tokens/${mint}`,
      {},
      5 * 60_000,
    );
    const pool = await topSolanaPool(mint);
    return {
      kind: "onchain",
      ref: info.data.attributes.address,
      symbol: info.data.attributes.symbol.toUpperCase(),
      name: info.data.attributes.name,
      poolAddress: pool ?? undefined,
    };
  } catch (e) {
    if (e instanceof CoinGeckoError && e.status === 404) return null;
    throw e;
  }
}

export async function topSolanaPool(mint: string): Promise<string | null> {
  const r = await get<{ data: Array<{ attributes: { address: string } }> }>(
    `/onchain/networks/${SOLANA}/tokens/${mint}/pools`,
    { page: 1 },
    5 * 60_000,
  );
  return r.data?.[0]?.attributes.address ?? null;
}

/**
 * Turns what the user typed ("BONK", "dogwifhat", a mint address) into up to 3 candidates.
 * Listed coins come first, ordered by market cap rank; exact ticker matches are preferred.
 */
export async function resolveToken(query: string): Promise<TokenCandidate[]> {
  const q = query.trim().replace(/^\$/, "");
  if (looksLikeSolanaAddress(q)) {
    const t = await solanaTokenByAddress(q);
    return t ? [t] : [];
  }
  const coins = await searchCoins(q);
  const upper = q.toUpperCase();
  const ranked = coins
    .map((c) => ({ c, exact: c.symbol === upper || c.name.toUpperCase() === upper }))
    .sort((a, b) => {
      if (a.exact !== b.exact) return a.exact ? -1 : 1;
      return (a.c.marketCapRank ?? 1e9) - (b.c.marketCapRank ?? 1e9);
    })
    .map((x) => x.c);
  if (ranked.length > 0) return ranked.slice(0, 3);
  const pools = await searchSolanaPools(q);
  return pools.slice(0, 3);
}

// ---------- Prices ----------

/** /simple/price for listed coins. Returns USD price per coin id. */
export async function coinPrices(ids: string[]): Promise<Record<string, number>> {
  if (ids.length === 0) return {};
  const out: Record<string, number> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const r = await get<Record<string, { usd?: number }>>(
      "/simple/price",
      { ids: chunk.join(","), vs_currencies: "usd", precision: "full" },
      20_000,
    );
    for (const [id, v] of Object.entries(r)) if (typeof v.usd === "number") out[id] = v.usd;
  }
  return out;
}

/** /onchain/simple/networks/solana/token_price for Solana mints. Returns USD price per mint. */
export async function solanaTokenPrices(mints: string[]): Promise<Record<string, number>> {
  if (mints.length === 0) return {};
  const out: Record<string, number> = {};
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const r = await get<{ data: { attributes: { token_prices: Record<string, string | null> } } }>(
      `/onchain/simple/networks/${SOLANA}/token_price/${chunk.join(",")}`,
      {},
      20_000,
    );
    for (const [mint, p] of Object.entries(r.data?.attributes?.token_prices ?? {})) {
      if (p !== null && p !== undefined && !Number.isNaN(Number(p))) out[mint] = Number(p);
    }
  }
  return out;
}

export async function currentPrice(t: Pick<TokenCandidate, "kind" | "ref">): Promise<number | null> {
  const prices = t.kind === "coin" ? await coinPrices([t.ref]) : await solanaTokenPrices([t.ref]);
  // Onchain addresses can come back in a different case; match case-insensitively.
  const exact = prices[t.ref];
  if (exact !== undefined) return exact;
  const k = Object.keys(prices).find((x) => x.toLowerCase() === t.ref.toLowerCase());
  return k ? prices[k]! : null;
}

// ---------- History ----------

/** /coins/{id}/market_chart/range: price points between two times (unix ms). */
export async function coinPriceRange(id: string, fromMs: number, toMs: number): Promise<PricePoint[]> {
  const r = await get<{ prices: Array<[number, number]> }>(
    `/coins/${encodeURIComponent(id)}/market_chart/range`,
    { vs_currency: "usd", from: Math.floor(fromMs / 1000), to: Math.ceil(toMs / 1000), precision: "full" },
    60_000,
  );
  return (r.prices ?? []).map(([t, price]) => ({ t, price }));
}

/**
 * /onchain/networks/solana/pools/{pool}/ohlcv/{timeframe}: candles between two times.
 * Picks minute candles for spans under ~16 hours, hourly otherwise.
 */
export async function poolOhlcvRange(pool: string, fromMs: number, toMs: number): Promise<PricePoint[]> {
  const spanMin = (toMs - fromMs) / 60_000;
  const timeframe = spanMin <= 1000 ? "minute" : spanMin <= 1000 * 60 ? "hour" : "day";
  const r = await get<{ data: { attributes: { ohlcv_list: Array<[number, number, number, number, number, number]> } } }>(
    `/onchain/networks/${SOLANA}/pools/${pool}/ohlcv/${timeframe}`,
    { before_timestamp: Math.ceil(toMs / 1000), limit: 1000, currency: "usd", token: "base" },
    60_000,
  );
  return (r.data?.attributes?.ohlcv_list ?? [])
    .map(([ts, _o, h, l, c]) => ({ t: ts * 1000, price: c, high: h, low: l }))
    .filter((p) => p.t >= fromMs - 60_000 && p.t <= toMs)
    .sort((a, b) => a.t - b.t);
}

export async function priceHistory(
  t: { kind: "coin" | "onchain"; ref: string; poolAddress?: string | null },
  fromMs: number,
  toMs: number,
): Promise<PricePoint[]> {
  if (t.kind === "coin") return coinPriceRange(t.ref, fromMs, toMs);
  const pool = t.poolAddress ?? (await topSolanaPool(t.ref));
  if (!pool) return [];
  return poolOhlcvRange(pool, fromMs, toMs);
}

/** Attribution line required wherever CoinGecko data is shown. */
export const ATTRIBUTION = "Price data by CoinGecko";
export const ATTRIBUTION_URL = "https://www.coingecko.com/en/api";
