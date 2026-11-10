import { describe, expect, it } from "vitest";
import { dailyGoalProgress } from "./progress";
import type { NutritionTotals } from "@/lib/nutrition/totals";
const totals: NutritionTotals = { calories: "0", proteinG: "0", carbsG: "0", fatG: "0" };
describe("daily goal progress", () => {
  it("shows explicit recorded zero separately from missing food records", () => {
    const goals = { dailyCalories: "2000", dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null };
    expect(dailyGoalProgress(goals, totals, true)[0]).toMatchObject({ actual: "0", target: "2000" });
    expect(dailyGoalProgress(goals, totals, false)[0].actual).toBeNull();
  });
  it("supports absent goals", () => expect(dailyGoalProgress(null, totals, true)).toEqual([]));

  it("calculates remaining and exceeded amounts with Decimal-safe percentages", () => {
    const goals = { dailyCalories: "2000", dailyProteinG: "100", dailyCarbsG: "250", dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null };
    const entries = dailyGoalProgress(goals, { calories: "1750.25", proteinG: "110.5", carbsG: "0", fatG: "0" }, true);
    expect(entries[0]).toMatchObject({ actual: "1750.25", remaining: "249.75", exceededBy: null, percent: "87.5" });
    expect(entries[1]).toMatchObject({ actual: "110.5", remaining: null, exceededBy: "10.5", percent: "110.5" });
    expect(entries[2]).toMatchObject({ actual: "0", remaining: "250", exceededBy: null, percent: "0" });
  });

  it("does not show progress for missing records or a zero target", () => {
    const goals = { dailyCalories: "0", dailyProteinG: "100", dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null };
    const entries = dailyGoalProgress(goals, totals, false);
    expect(entries[0]).toMatchObject({ actual: null, remaining: null, exceededBy: null, percent: null });
    expect(entries[1]).toMatchObject({ actual: null, percent: null });
  });
});
