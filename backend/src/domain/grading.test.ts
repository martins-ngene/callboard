import { describe, expect, it } from "vitest";
import { gradeAtDeadline, gradeLive, neededMovePct, validateDirection } from "./grading.js";

const t0 = new Date("2026-12-14T10:00:00Z");
const deadline = new Date("2026-12-14T12:00:00Z");
const above = { direction: "above" as const, targetPrice: 110, calledAt: t0, deadline };
const below = { direction: "below" as const, targetPrice: 90, calledAt: t0, deadline };
const at = (iso: string) => new Date(iso).getTime();

describe("gradeLive", () => {
  it("hits when the live price crosses the target before the deadline", () => {
    const v = gradeLive(above, 111, new Date("2026-12-14T11:00:00Z"));
    expect(v).toMatchObject({ status: "hit", price: 111, method: "live_price" });
  });
  it("counts touching the target exactly as a hit", () => {
    expect(gradeLive(below, 90, new Date("2026-12-14T11:00:00Z")).status).toBe("hit");
  });
  it("stays open below the target", () => {
    expect(gradeLive(above, 109.99, new Date("2026-12-14T11:00:00Z")).status).toBe("open");
  });
  it("never hits after the deadline from a live price", () => {
    expect(gradeLive(above, 200, new Date("2026-12-14T12:00:01Z")).status).toBe("open");
  });
});

describe("gradeAtDeadline", () => {
  it("finds a brief touch through the candle high", () => {
    const history = [
      { t: at("2026-12-14T10:30:00Z"), price: 100, high: 104, low: 99 },
      { t: at("2026-12-14T11:00:00Z"), price: 105, high: 112, low: 103 },
      { t: at("2026-12-14T11:30:00Z"), price: 101, high: 106, low: 100 },
    ];
    const v = gradeAtDeadline(above, history, 101);
    expect(v).toMatchObject({ status: "hit", price: 112, method: "ohlcv_confirmation" });
    if (v.status === "hit") expect(v.at.toISOString()).toBe("2026-12-14T11:00:00.000Z");
  });
  it("uses candle lows for below calls", () => {
    const history = [{ t: at("2026-12-14T11:00:00Z"), price: 95, high: 96, low: 89 }];
    expect(gradeAtDeadline(below, history, 95).status).toBe("hit");
  });
  it("ignores points after the deadline", () => {
    const history = [{ t: at("2026-12-14T12:05:00Z"), price: 120, high: 125, low: 118 }];
    const v = gradeAtDeadline(above, history, 100);
    expect(v).toMatchObject({ status: "miss", method: "deadline", price: 100 });
  });
  it("misses with the last price in the window", () => {
    const history = [
      { t: at("2026-12-14T10:30:00Z"), price: 101 },
      { t: at("2026-12-14T11:50:00Z"), price: 104 },
    ];
    expect(gradeAtDeadline(above, history, null)).toMatchObject({ status: "miss", price: 104 });
  });
});

describe("helpers", () => {
  it("computes the needed move", () => {
    expect(neededMovePct(100, 125)).toBeCloseTo(25);
    expect(neededMovePct(100, 80)).toBeCloseTo(-20);
  });
  it("rejects targets on the wrong side of the price", () => {
    expect(validateDirection("above", 100, 90)).not.toBeNull();
    expect(validateDirection("below", 100, 110)).not.toBeNull();
    expect(validateDirection("above", 100, 110)).toBeNull();
  });
});
