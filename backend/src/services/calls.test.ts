import { describe, expect, it } from "vitest";
import { deadlineProblem } from "./calls.js";

const limits = { minMinutes: 5, maxDays: 90 };
const now = new Date("2026-12-15T01:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

describe("deadlineProblem", () => {
  it("accepts 'in 5 minutes' even after a few seconds of parsing", () => {
    expect(deadlineProblem(at(5 * 60_000 - 5_000), now, limits, "prepare")).toBeNull();
  });
  it("rejects deadlines clearly under the minimum", () => {
    expect(deadlineProblem(at(3 * 60_000), now, limits, "prepare")).toMatch(/at least 5 minutes/);
  });
  it("rejects deadlines over the maximum", () => {
    expect(deadlineProblem(at(91 * 86_400_000), now, limits, "prepare")).toMatch(/at most 90 days/);
  });
  it("lets a confirm through while at least a minute is left", () => {
    expect(deadlineProblem(at(2 * 60_000), now, limits, "confirm")).toBeNull();
    expect(deadlineProblem(at(30_000), now, limits, "confirm")).toMatch(/less than a minute/);
  });
});
