import type { Call } from "./api";

export const money = (n: number) =>
  "$" +
  n.toLocaleString("en-US", {
    minimumFractionDigits: n < 10 ? 2 : 0,
    maximumFractionDigits: n < 0.01 ? 14 : 6,
  });
export const rate = (n: number | null) =>
  n === null ? "—" : Math.round(n * 100) + "%";
export const move = (n: number) => (n > 0 ? "+" : "") + n.toFixed(1) + "%";
export const nameOf = (p: Call["caller"]) =>
  p?.username ? "@" + p.username : (p?.displayName ?? "Caller");
export const callerUrl = (name: string) =>
  "/callers/" + encodeURIComponent(name);
export const priceOf = (c: Call) => c.lastPrice ?? c.priceAtCall;
export const distance = (c: Call) =>
  (Math.abs(priceOf(c) - c.targetPrice) / c.targetPrice) * 100;
export const stateOf = (c: Call) =>
  c.status === "open" && distance(c) <= 5 ? "close" : c.status;
export const labels = {
  open: "⏳ Open",
  close: "🔥 Close",
  hit: "🎯 Hit",
  miss: "✕ Missed",
};
export const stamp = { open: "⏳ Open", hit: "✓ Hit", miss: "✕ Missed" };
export const shortCall = (c: Call) =>
  c.token.symbol +
  " " +
  (c.direction === "above" ? "▲" : "▼") +
  " " +
  money(c.targetPrice);
export const headline = (c: Call) =>
  c.token.symbol + " " + c.direction + " " + money(c.targetPrice);
export const utc = (s: string) =>
  new Date(s).toISOString().slice(11, 16) + " UTC";
export const date = (s: string) =>
  new Date(s).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }) +
  ", " +
  utc(s);
export function duration(ms: number) {
  const min = Math.max(0, Math.floor(ms / 60000)),
    h = Math.floor(min / 60);
  return h >= 24
    ? Math.floor(h / 24) + "d " + (h % 24) + "h"
    : (h ? h + "h " : "") + (min % 60) + "m";
}
export const short = (s: string) => s.slice(0, 6) + "…" + s.slice(-6);
export function result(c: Call) {
  if (c.status === "open") return distance(c).toFixed(1) + "% away";
  const method =
    c.resolveMethod === "ohlcv_confirmation"
      ? c.direction === "above"
        ? "Candle high"
        : "Candle low"
      : c.resolveMethod === "deadline"
        ? "Deadline"
        : "Live price";
  return [
    method,
    c.resolvePrice != null ? money(c.resolvePrice) : "",
    c.resolvedAt ? utc(c.resolvedAt) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
