import type { Call, PricePoint } from "./api";

// A common coordinate system keeps the social card and proof page in sync.
export function plot(c: Call, series: PricePoint[], now: number) {
  const start = Date.parse(c.calledAt),
    end = Date.parse(c.deadline);
  const time = c.resolvedAt ? Date.parse(c.resolvedAt) : Math.min(now, end);
  const points = series.filter((p) => p.t >= start && p.t <= time);
  const data: PricePoint[] = [{ t: start, price: c.priceAtCall }, ...points];
  if (c.resolvePrice !== null) data.push({ t: time, price: c.resolvePrice });
  else if (
    c.lastCheckedAt &&
    c.lastPrice !== null &&
    Date.parse(c.lastCheckedAt) >= data[data.length - 1].t
  )
    data.push({
      t: Math.min(time, Date.parse(c.lastCheckedAt)),
      price: c.lastPrice,
    });
  const prices = [
    c.targetPrice,
    ...data.flatMap((p) => [p.low ?? p.price, p.high ?? p.price, p.price]),
  ];
  const min = Math.min(...prices),
    max = Math.max(...prices);
  const x = (t: number) =>
    Math.max(0, Math.min(1000, (1000 * (t - start)) / (end - start)));
  const y = (v: number) => 282 - ((v - min) * 244) / (max - min || 1);
  const last = data[data.length - 1];
  return {
    line: data.map((p) => x(p.t) + "," + y(p.price)).join(" "),
    target: y(c.targetPrice),
    mx: x(last.t),
    my: y(last.price),
    until: x(time),
    candles: points
      .filter((p) => p.high != null && p.low != null)
      .map((p) => "M" + x(p.t) + " " + y(p.high!) + "V" + y(p.low!))
      .join(""),
  };
}
