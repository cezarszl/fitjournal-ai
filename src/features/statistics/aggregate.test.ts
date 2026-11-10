import { describe, expect, it } from "vitest";
import { aggregateStatistics, type DailyRecord, type WeightRecord } from "./aggregate";
import { statisticsPeriod } from "./range";

const period = statisticsPeriod("7d", "2026-01-07");
const item = (calories: string, proteinG: string, carbsG: string, fatG: string) => ({ calories, proteinG, carbsG, fatG });

describe("statistics aggregation", () => {
  it("sums full-quantity nutrition, averages only recorded meal days, and distinguishes missing from zero", () => {
    const dailyRecords: DailyRecord[] = [
      { date: "2026-01-01", meals: [{ items: [item("200.25", "20", "30", "5")] }], activities: [] },
      { date: "2026-01-02", meals: [{ items: [item("0", "0", "0", "0")] }], activities: [] },
      { date: "2026-01-03", meals: [], activities: [{ type: "TENNIS", durationMinutes: 45, distanceKm: null, caloriesBurned: null, energyIsEstimate: false }] },
    ];
    const result = aggregateStatistics({ period, dailyRecords, weightsInRange: [], latestWeights: [] });
    expect(result.coverage).toEqual({ mealDays: 2, rangeDays: 7 });
    expect(result.averages).toEqual({ calories: "100.1", proteinG: "10", carbsG: "15", fatG: "2.5" });
    expect(result.dailyNutrition[0]).toMatchObject({ hasMeals: true, totals: { calories: "200.25" } });
    expect(result.dailyNutrition[1]).toMatchObject({ hasMeals: true, totals: { calories: "0" } });
    expect(result.dailyNutrition[2]).toEqual({ date: "2026-01-03", hasMeals: false, estimatedItemCount: 0, totals: null });
    expect(result.dailyNutrition[6]).toEqual({ date: "2026-01-07", hasMeals: false, estimatedItemCount: 0, totals: null });
  });

  it("aggregates run pace by total valid duration divided by total valid distance", () => {
    const runs: DailyRecord[] = [{ date: "2026-01-01", meals: [], activities: [
      { type: "RUN", durationMinutes: 30, distanceKm: "5", caloriesBurned: "300", energyIsEstimate: true },
      { type: "RUN", durationMinutes: 30, distanceKm: "10", caloriesBurned: null, energyIsEstimate: false },
      { type: "RUN", durationMinutes: 15, distanceKm: null, caloriesBurned: null, energyIsEstimate: false },
      { type: "RUN", durationMinutes: null, distanceKm: "2", caloriesBurned: null, energyIsEstimate: false },
      { type: "RUN", durationMinutes: 1441, distanceKm: "bad", caloriesBurned: null, energyIsEstimate: false },
      { type: "TENNIS", durationMinutes: 45, distanceKm: null, caloriesBurned: "0", energyIsEstimate: true },
    ] }];
    const result = aggregateStatistics({ period, dailyRecords: runs, weightsInRange: [], latestWeights: [] });
    expect(result.activities).toMatchObject({
      sessionCount: 6, knownDurationMinutes: 120, runningCount: 5,
      runningDistanceKm: "17", runsWithDistance: 3, pacedRuns: 2,
      averageRunningPace: "4:00", recordedBurnEstimates: { calories: "300", count: 2 },
    });
    expect(result.activities.byType.RUN).toEqual({ count: 5, durationMinutes: 75 });
    expect(result.activities.byType.TENNIS).toEqual({ count: 1, durationMinutes: 45 });
  });

  it("uses exact moving seconds once when legacy rounded minutes also exist", () => {
    const result = aggregateStatistics({ period, dailyRecords: [{ date: "2026-01-01", meals: [], activities: [
      { type: "RUN", durationMinutes: 31, durationSeconds: 1801, distanceKm: "5", caloriesBurned: null, energyIsEstimate: false },
    ] }], weightsInRange: [], latestWeights: [] });
    expect(result.activities.knownDurationMinutes).toBe(30);
    expect(result.activities.byType.RUN.durationMinutes).toBe(30);
    expect(result.activities.averageRunningPace).toBe("6:00");
  });

  it("compares latest and previous real weights and handles empty/single-measurement ranges", () => {
    const latestWeights: WeightRecord[] = [{ date: "2026-01-07", weightKg: "70.25" }, { date: "2026-01-06", weightKg: "70.50" }];
    const result = aggregateStatistics({ period, dailyRecords: [], weightsInRange: [latestWeights[0]], latestWeights });
    expect(result.averages).toBeNull();
    expect(result.coverage.mealDays).toBe(0);
    expect(result.weight).toMatchObject({ latest: latestWeights[0], previous: latestWeights[1], changeKg: "-0.25", measurements: [latestWeights[0]] });
    expect(result.activities).toMatchObject({ sessionCount: 0, averageRunningPace: null, runningDistanceKm: "0", recordedBurnEstimates: { calories: null, count: 0 } });

    const empty = aggregateStatistics({ period, dailyRecords: [], weightsInRange: [], latestWeights: [] });
    expect(empty.weight).toEqual({ latest: null, previous: null, changeKg: null, targetWeightKg: null, measurements: [] });
    expect(empty.dailyNutrition.every((day) => day.totals === null)).toBe(true);
  });

  it("returns a configured target without inventing one when absent", () => {
    const configured = aggregateStatistics({ period, dailyRecords: [], weightsInRange: [], latestWeights: [], targetWeightKg: "68.5" });
    const absent = aggregateStatistics({ period, dailyRecords: [], weightsInRange: [], latestWeights: [] });
    expect(configured.weight.targetWeightKg).toBe("68.5");
    expect(absent.weight.targetWeightKg).toBeNull();
  });

  it("preserves per-day activity facts and marks dates without activity records", () => {
    const result = aggregateStatistics({ period, dailyRecords: [{ date: "2026-01-01", meals: [], activities: [
      { type: "RUN", durationMinutes: 30, distanceKm: "5.25", caloriesBurned: null, energyIsEstimate: false },
      { type: "TENNIS", durationMinutes: null, distanceKm: null, caloriesBurned: null, energyIsEstimate: false },
    ] }], weightsInRange: [], latestWeights: [] });
    expect(result.dailyActivity[0]).toMatchObject({ hasActivityRecords: true, sessionCount: 2, knownDurationMinutes: 30, runningDistanceKm: "5.25" });
    expect(result.dailyActivity[1]).toMatchObject({ hasActivityRecords: false, sessionCount: 0, runningDistanceKm: "0" });
  });
});
