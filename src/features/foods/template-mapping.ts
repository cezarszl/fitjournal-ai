import type { MealTemplateView } from "./service";

/** Copies template snapshots as-is to a new editable meal draft for the selected calendar date. */
export function templateToMealDraft(template: MealTemplateView, date: string) {
  return {
    date, name: template.name, eatenAt: null, notes: null,
    items: template.items.map((item) => ({
      name: item.ingredientName, quantity: item.quantity, unit: item.unit,
      calories: item.calories, proteinG: item.proteinG, carbsG: item.carbsG, fatG: item.fatG,
      isEstimate: item.isEstimate, foodProductId: item.foodProductId, nutritionSource: item.nutritionSource,
    })),
  };
}
