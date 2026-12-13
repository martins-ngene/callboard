/** Formatting helpers shared by the bot and the API. */

export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return "n/a";
  const abs = Math.abs(n);
  if (abs >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (abs >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  if (abs === 0) return "$0";
  // Small prices: keep 4 significant digits, e.g. $0.00002431
  return "$" + n.toPrecision(4).replace(/\.?0+e/, "e").replace(/(\.\d*?)0+$/, "$1");
}

export function formatPct(n: number): string {
  const s = n >= 0 ? "+" : "";
  return `${s}${n.toFixed(Math.abs(n) < 10 ? 1 : 0)}%`;
}

export function formatUtc(d: Date): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${hh}:${mm} UTC`;
}

/** Escapes text for Telegram HTML parse mode. */
export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
