import { describe, expect, it } from "vitest";
import { esc, formatPct, formatUsd, formatUtc } from "./format.js";
import { targetFromKind } from "../services/calls.js";

describe("format", () => {
  it("formats prices across magnitudes", () => {
    expect(formatUsd(241.18)).toBe("$241.18");
    expect(formatUsd(96123.5)).toBe("$96,123.5");
    expect(formatUsd(0.00002431)).toBe("$0.00002431");
  });
  it("formats percentages with a sign", () => {
    expect(formatPct(24.4)).toBe("+24%");
    expect(formatPct(4.44)).toBe("+4.4%");
    expect(formatPct(-20)).toBe("-20%");
  });
  it("formats UTC times", () => {
    expect(formatUtc(new Date("2026-12-18T23:59:00Z"))).toBe("18 Dec 23:59 UTC");
  });
  it("escapes HTML", () => {
    expect(esc("<b>&")).toBe("&lt;b&gt;&amp;");
  });
  it("turns percent targets into prices", () => {
    expect(targetFromKind("percent", 40, 100)).toBeCloseTo(140);
    expect(targetFromKind("price", 3, 2)).toBe(3);
  });
});
