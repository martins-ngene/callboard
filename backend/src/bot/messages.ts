/**
 * Every message the bot sends. UI/UX owns the wording here; keep functions pure so copy can change
 * without touching bot logic. Telegram HTML parse mode: only <b>, <i>, <a>, <code> are used.
 */
import { ATTRIBUTION, ATTRIBUTION_URL } from "../coingecko/client.js";
import type { CallRow, CallerStats, PendingPayload } from "../db/repo.js";
import { esc, formatPct, formatUsd, formatUtc } from "../domain/format.js";
import { neededMovePct } from "../domain/grading.js";
import { explorerTxUrl } from "../solana/memo.js";

const attribution = `<i><a href="${ATTRIBUTION_URL}">${ATTRIBUTION}</a></i>`;

export const working = {
  reading: "⏳ Reading your call…",
  pricing: (symbol: string) => `⏳ Found <b>${esc(symbol)}</b>. Getting the CoinGecko price…`,
  recording: "⏳ Recording onchain…",
};

export function help(botUsername: string): string {
  return [
    "<b>Callboard</b> records crypto price calls on Solana and grades them automatically with CoinGecko prices.",
    "",
    "<b>Make a call</b>",
    "Send it in plain words, for example:",
    "• <code>SOL above $300 by Friday</code>",
    "• <code>BONK +40% in 48h</code>",
    "• <code>/call WIF to $3 by end of month</code>",
    `In groups, use <code>/call@${esc(botUsername)} …</code> or reply to one of my messages.`,
    "Group admins: make me an admin (no permissions needed) so plain /call and mentions work too.",
    "",
    "<b>Commands</b>",
    "/mycalls: your calls and hit rate",
    "/leaderboard: top callers",
    "/caller @username: someone's record",
    "/help: this message",
  ].join("\n");
}

export function confirmCard(p: PendingPayload): string {
  const t = p.candidates[p.chosen]!;
  const move = neededMovePct(p.priceAtCall, p.targetPrice);
  const lines = [
    "<b>Check your call</b>",
    "",
    `<b>${esc(t.symbol)}</b> (${esc(t.name)}) ${p.direction} <b>${formatUsd(p.targetPrice)}</b>`,
    `by <b>${formatUtc(new Date(p.deadline))}</b>`,
    "",
    `Price now: ${formatUsd(p.priceAtCall)} (CoinGecko, ${formatUtc(new Date(p.priceSourceAt))})`,
    `Needs: ${formatPct(move)}`,
  ];
  if (p.candidates.length > 1) lines.push("", "Wrong token? Pick another below.");
  lines.push("", "Tap <b>Confirm</b> to record it onchain. This can't be edited afterwards.", "", attribution);
  return lines.join("\n");
}

export function receipt(call: CallRow, proofUrl: string): string {
  const move = neededMovePct(call.price_at_call, call.target_price);
  return [
    "📌 <b>Call recorded</b>",
    "",
    `<b>${esc(call.symbol)}</b> ${call.direction} <b>${formatUsd(call.target_price)}</b> by ${formatUtc(new Date(call.deadline))}`,
    `Price at call: ${formatUsd(call.price_at_call)} (CoinGecko, ${formatUtc(new Date(call.price_source_at))})`,
    `Needs: ${formatPct(move)}`,
    "",
    `🔗 <a href="${explorerTxUrl(call.memo_signature!)}">Onchain receipt</a> · <a href="${proofUrl}">Proof page</a>`,
    "",
    attribution,
  ].join("\n");
}

export function result(call: CallRow, v: { status: "hit" | "miss"; at: Date; price: number | null; method: string }, stats: CallerStats | null, proofUrl: string): string {
  const head =
    v.status === "hit"
      ? `✅ <b>HIT</b>: ${esc(call.symbol)} reached ${formatUsd(v.price!)} at ${formatUtc(v.at)}`
      : `❌ <b>MISS</b>: ${esc(call.symbol)} didn't reach ${formatUsd(call.target_price)} by ${formatUtc(new Date(call.deadline))}`;
  const lines = [head, "", `Call: ${call.direction} ${formatUsd(call.target_price)} · price at call ${formatUsd(call.price_at_call)}`];
  if (v.status === "miss" && v.price !== null) lines.push(`Last price before the deadline: ${formatUsd(v.price)}`);
  lines.push(`Checked with: ${v.method === "live_price" ? "live CoinGecko price" : v.method === "ohlcv_confirmation" ? "CoinGecko price history (candle highs and lows)" : "CoinGecko price history up to the deadline"}`);
  if (stats && stats.hit_rate !== null) {
    lines.push("", `Record: ${stats.hits}/${stats.hits + stats.misses} (${Math.round(stats.hit_rate * 100)}%)`);
  }
  const links = [`<a href="${proofUrl}">Proof page</a>`];
  if (call.memo_signature) links.push(`<a href="${explorerTxUrl(call.memo_signature)}">Call receipt</a>`);
  if (call.result_signature) links.push(`<a href="${explorerTxUrl(call.result_signature)}">Result receipt</a>`);
  lines.push("", "🔗 " + links.join(" · "), "", attribution);
  return lines.join("\n");
}

export function callerCard(who: string, stats: CallerStats | null, calls: CallRow[]): string {
  if (!stats || stats.total === 0) return `${esc(who)} hasn't made any recorded calls yet.`;
  const rate = stats.hit_rate === null ? "no results yet" : `${Math.round(stats.hit_rate * 100)}% (${stats.hits}/${stats.hits + stats.misses})`;
  const lines = [`<b>${esc(who)}</b>`, `Hit rate: ${rate}`, `Open calls: ${stats.open}`, ""];
  for (const c of calls.slice(0, 8)) {
    const icon = c.status === "hit" ? "✅" : c.status === "miss" ? "❌" : "⏳";
    lines.push(`${icon} ${esc(c.symbol)} ${c.direction} ${formatUsd(c.target_price)} by ${formatUtc(new Date(c.deadline))}`);
  }
  return lines.join("\n");
}

export function leaderboardCard(rows: CallerStats[], minResolved: number, webUrl: string): string {
  if (rows.length === 0) return `No one has ${minResolved} resolved calls yet. Make some calls!`;
  const lines = ["🏆 <b>Top callers</b>", ""];
  rows.slice(0, 10).forEach((r, i) => {
    const name = r.username ? `@${r.username}` : r.display_name;
    lines.push(`${i + 1}. ${esc(name)}: ${Math.round((r.hit_rate ?? 0) * 100)}% (${r.hits}/${r.hits + r.misses})`);
  });
  lines.push("", `Minimum ${minResolved} resolved calls. <a href="${webUrl}/leaderboard">Full board</a>`);
  return lines.join("\n");
}

export const errors = {
  generic: "Something went wrong on my side. Please try again in a minute.",
  rejected: (reason: string) => `I can't record that: ${esc(reason)}.`,
  expired: "That confirmation expired. Send the call again.",
  notOwner: "Only the person who made this call can confirm it.",
  alreadyTaken: "This call was already confirmed or cancelled.",
  cancelled: "Cancelled. Nothing was recorded.",
  callerNotFound: (u: string) => `I don't know ${esc(u)} yet. They need to make a call first.`,
};
