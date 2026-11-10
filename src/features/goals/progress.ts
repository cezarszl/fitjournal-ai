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
  ] as const).filter((row) => row[1] !== null).map(([label, target, actual, unit]) => ({
    label, target: target!, actual: hasMeals ? new Decimal(actual).toString() : null, unit,
  }));
}
