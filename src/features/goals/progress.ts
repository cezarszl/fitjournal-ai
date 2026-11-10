import Decimal from "decimal.js";
import type { GoalsView } from "./service";
import type { NutritionTotals } from "@/lib/nutrition/totals";

export function dailyGoalProgress(goals: GoalsView | null, totals: NutritionTotals, hasMeals: boolean) {
  if (!goals) return [];
  return ([
    ["Calories", goals.dailyCalories, totals.calories, "kcal"],
    ["Protein", goals.dailyProteinG, totals.proteinG, "g"],
    ["Carbohydrates", goals.dailyCarbsG, totals.carbsG, "g"],
    ["Fat", goals.dailyFatG, totals.fatG, "g"],
  ] as const).filter((row) => row[1] !== null).map(([label, target, total, unit]) => {
    const actual = hasMeals ? new Decimal(total) : null;
    const targetValue = new Decimal(target!);
    const remainingValue = actual ? targetValue.minus(actual) : null;
    return {
      label,
      target: target!,
      actual: actual?.toString() ?? null,
      unit,
      remaining: remainingValue && remainingValue.greaterThanOrEqualTo(0) ? remainingValue.toString() : null,
      exceededBy: remainingValue?.lessThan(0) ? remainingValue.negated().toString() : null,
      percent: actual && targetValue.greaterThan(0) ? actual.div(targetValue).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toString() : null,
    };
  });
}
