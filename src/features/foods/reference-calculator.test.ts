import { describe, expect, it } from "vitest";
import { toReferenceNutrition } from "./reference-calculator";

const complete = { calories: "250", proteinG: "20", carbsG: "30", fatG: "10" };

describe("full-quantity nutrition reference conversion", () => {
  it("converts 250 g consumed totals into per-100 g values with decimal rounding", () => {
    expect(toReferenceNutrition("250", "g", complete)).toEqual({ ok: true, value: { referenceQuantity: "100", referenceUnit: "G", calories: "100.00", proteinG: "8.00", carbsG: "12.00", fatG: "4.00" } });
  });

  it("supports kg and liters without floating-point arithmetic", () => {
    expect(toReferenceNutrition("0.25", "kg", complete)).toMatchObject({ ok: true, value: { referenceUnit: "G", calories: "100.00" } });
    expect(toReferenceNutrition("0.5", "l", { calories: "100", proteinG: "2", carbsG: "5", fatG: "3" })).toMatchObject({ ok: true, value: { referenceUnit: "ML", calories: "20.00" } });
  });

  it("rejects missing quantities, missing nutrients, pieces, and nonpositive values", () => {
    expect(toReferenceNutrition(null, "g", complete).ok).toBe(false);
    expect(toReferenceNutrition("1", "piece", complete).ok).toBe(false);
    expect(toReferenceNutrition("-1", "g", complete).ok).toBe(false);
    expect(toReferenceNutrition("100", "g", { ...complete, fatG: null }).ok).toBe(false);
  });
});
