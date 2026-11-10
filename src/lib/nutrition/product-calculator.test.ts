import { describe, expect, it } from "vitest";
import { calculateProductNutrition } from "./product-calculator";

const product = { referenceQuantity: "100", referenceUnit: "G" as const, calories: "250", proteinG: "10", carbsG: "20", fatG: "5" };
describe("food product nutrition conversion", () => {
  it("scales reference totals using Decimal arithmetic and MealItem precision", () => {
    expect(calculateProductNutrition(product, "250", "g")).toEqual({ ok: true, value: { calories: "625.00", proteinG: "25.00", carbsG: "50.00", fatG: "12.50" } });
  });
  it("converts compatible units and rounds half up to two decimals", () => {
    expect(calculateProductNutrition(product, "0.25", "kg")).toMatchObject({ ok: true, value: { calories: "625.00" } });
    expect(calculateProductNutrition({ ...product, calories: "1" }, "0.5", "g")).toMatchObject({ ok: true, value: { calories: "0.01" } });
  });
  it("rejects invalid quantities and incompatible or ambiguous units", () => {
    expect(calculateProductNutrition(product, "-1", "g")).toEqual({ ok: false, error: "INVALID_QUANTITY" });
    expect(calculateProductNutrition(product, "2", "piece")).toEqual({ ok: false, error: "INCOMPATIBLE_UNIT" });
    expect(calculateProductNutrition({ ...product, referenceUnit: "ML" }, "2", "g")).toEqual({ ok: false, error: "INCOMPATIBLE_UNIT" });
  });
});
