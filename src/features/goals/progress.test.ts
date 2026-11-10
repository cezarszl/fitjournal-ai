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
});
