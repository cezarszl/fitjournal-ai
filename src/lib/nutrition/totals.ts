import { Prisma } from "@/generated/prisma/client";

export type NutritionValue = string | Prisma.Decimal;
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
  const totals = items.reduce<{ calories: Prisma.Decimal; proteinG: Prisma.Decimal; carbsG: Prisma.Decimal; fatG: Prisma.Decimal }>(
    (sum, item) => ({
      calories: sum.calories.plus(item.calories),
      proteinG: sum.proteinG.plus(item.proteinG),
      carbsG: sum.carbsG.plus(item.carbsG),
      fatG: sum.fatG.plus(item.fatG),
    }),
    {
      calories: new Prisma.Decimal(0),
      proteinG: new Prisma.Decimal(0),
      carbsG: new Prisma.Decimal(0),
      fatG: new Prisma.Decimal(0),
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
