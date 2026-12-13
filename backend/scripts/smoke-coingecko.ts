/**
 * Checks the CoinGecko key and the endpoints Callboard uses.
 * Usage: npm run smoke:coingecko -- [query]   (default query: bonk)
 */
import { currentPrice, priceHistory, resolveToken } from "../src/coingecko/client.js";

const q = process.argv[2] ?? "bonk";
const candidates = await resolveToken(q);
console.log(`resolveToken(${q}) ->`, candidates);
if (candidates[0]) {
  const t = candidates[0];
  console.log("currentPrice ->", await currentPrice(t));
  const now = Date.now();
  const hist = await priceHistory({ kind: t.kind, ref: t.ref, poolAddress: t.poolAddress }, now - 3 * 3_600_000, now);
  console.log(`priceHistory (3h) -> ${hist.length} points`, hist.slice(-3));
}
const pools = await resolveToken("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"); // BONK mint
console.log("resolveToken(BONK mint) ->", pools);
