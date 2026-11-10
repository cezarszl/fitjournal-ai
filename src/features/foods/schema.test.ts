import { describe, expect, it } from "vitest";
import { createFoodProductSchema, createMealTemplateSchema } from "./schema";

describe("food library validation", () => {
  it("accepts gram and millilitre nutrition references with explicit provenance", () => {
    const base = { name: "Milk", brand: null, referenceQuantity: "100", calories: "60", proteinG: "3", carbsG: "5", fatG: "3", nutritionSource: "USER_LABEL" as const };
    expect(createFoodProductSchema.parse({ ...base, referenceUnit: "ML" }).referenceUnit).toBe("ML");
    expect(createFoodProductSchema.parse({ ...base, referenceUnit: "G", nutritionSource: "ESTIMATE" }).nutritionSource).toBe("ESTIMATE");
  });
  it("rejects invalid portions, negative nutrients, and client ownership fields", () => {
    const base = { name: "Milk", brand: null, referenceQuantity: "0", referenceUnit: "G", calories: "60", proteinG: "3", carbsG: "5", fatG: "3", nutritionSource: "USER_LABEL" };
    expect(createFoodProductSchema.safeParse(base).success).toBe(false);
    expect(createFoodProductSchema.safeParse({ ...base, referenceQuantity: "100", calories: "-1" }).success).toBe(false);
    expect(createFoodProductSchema.safeParse({ ...base, referenceQuantity: "100", userId: "forged" }).success).toBe(false);
  });
  it("requires non-empty valid nutrient snapshots for templates", () => {
    const item = { foodProductId: null, nutritionSource: null, ingredientName: "Oats", quantity: "50", unit: "g", calories: "180", proteinG: "6", carbsG: "30", fatG: "3", isEstimate: false };
    expect(createMealTemplateSchema.safeParse({ name: "Oats", description: null, items: [item] }).success).toBe(true);
    expect(createMealTemplateSchema.safeParse({ name: "Empty", description: null, items: [] }).success).toBe(false);
  });
});
