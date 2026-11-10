import { describe, expect, it } from "vitest";
import type { MealTemplateView } from "./service";
import { templateToMealDraft } from "./template-mapping";

describe("meal template draft mapping", () => {
  it("copies full nutrient snapshots to the selected date without rescaling them", () => {
    const template = { id: "t1", userId: "private", name: "Oat bowl", description: null, createdAt: "2026-01-01", updatedAt: "2026-01-01", items: [{ id: "i1", templateId: "t1", foodProductId: null, nutritionSource: "USER_LABEL", ingredientName: "Oats", quantity: "50", unit: "g", calories: "185", proteinG: "6.5", carbsG: "30", fatG: "3.5", isEstimate: false }] } as MealTemplateView;
    const meal = templateToMealDraft(template, "2026-11-12");
    expect(meal.date).toBe("2026-11-12");
    expect(meal.items[0]).toMatchObject({ quantity: "50", calories: "185", proteinG: "6.5", foodProductId: null, nutritionSource: "USER_LABEL" });
  });
});
