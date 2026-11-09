import Decimal from "decimal.js";

export type NutritionValue = string | { toString(): string };
export type NutritionItem = {
  calories: NutritionValue;
  proteinG: NutritionValue;
  carbsG: NutritionValue;
  fatG: NutritionValue;
};
export type NutritionTotals = {
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};

export function mealNutritionTotals(items: readonly NutritionItem[]): NutritionTotals {
  const totals = items.reduce<{ calories: Decimal; proteinG: Decimal; carbsG: Decimal; fatG: Decimal }>(
    (sum, item) => ({
      calories: sum.calories.plus(item.calories.toString()),
      proteinG: sum.proteinG.plus(item.proteinG.toString()),
      carbsG: sum.carbsG.plus(item.carbsG.toString()),
      fatG: sum.fatG.plus(item.fatG.toString()),
    }),
    {
      calories: new Decimal(0),
      proteinG: new Decimal(0),
      carbsG: new Decimal(0),
      fatG: new Decimal(0),
    },
  );

  return {
    calories: totals.calories.toString(),
    proteinG: totals.proteinG.toString(),
    carbsG: totals.carbsG.toString(),
    fatG: totals.fatG.toString(),
  };
}

export function dailyNutritionTotals(
  meals: readonly { items: readonly NutritionItem[] }[],
): NutritionTotals {
  return mealNutritionTotals(meals.flatMap((meal) => meal.items));
}
