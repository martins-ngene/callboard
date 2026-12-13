import { describe, expect, it } from "vitest";
import { interpret } from "./parseCall.js";

const base = {
  is_call: true,
  token_query: "SOL",
  direction: "above",
  target_kind: "price",
  target_value: 300,
  deadline_iso: "2026-12-18T23:59:00Z",
  clarify_question: null,
};

describe("interpret", () => {
  it("accepts a complete call", () => {
    const r = interpret(base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.call).toMatchObject({ tokenQuery: "SOL", direction: "above", targetKind: "price", targetValue: 300 });
      expect(r.call.deadline.toISOString()).toBe("2026-12-18T23:59:00.000Z");
    }
  });
  it("strips a leading $ from the ticker", () => {
    const r = interpret({ ...base, token_query: "$BONK" });
    expect(r.ok && r.call.tokenQuery).toBe("BONK");
  });
  it("derives direction from a percent target", () => {
    const r = interpret({ ...base, direction: null, target_kind: "percent", target_value: -20 });
    expect(r.ok && r.call.direction).toBe("below");
  });
  it("passes through a clarifying question", () => {
    const r = interpret({ ...base, deadline_iso: null, clarify_question: "By when?" });
    expect(r).toEqual({ ok: false, reason: "clarify", question: "By when?" });
  });
  it("asks for a deadline when it is missing", () => {
    const r = interpret({ ...base, deadline_iso: null });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("clarify");
  });
  it("recognises chat that is not a call", () => {
    expect(interpret({ ...base, is_call: false })).toEqual({ ok: false, reason: "not_a_call" });
  });
  it("handles malformed model output", () => {
    const r = interpret({ nonsense: true });
    expect(r.ok).toBe(false);
  });
});
