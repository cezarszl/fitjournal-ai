import Decimal from "decimal.js";
import { dailyNutritionTotals, type NutritionTotals } from "@/lib/nutrition/totals";
import { shiftCalendarDate } from "@/lib/dates/calendar-date";
import type { StatisticsPeriod } from "./range";

export type ActivityKind = "RUN" | "TENNIS" | "GYM" | "BODYWEIGHT";
export type ActivityRecord = {
  type: ActivityKind;
  durationMinutes: number | null;
  durationSeconds?: number | null;
  distanceKm: string | null;
  caloriesBurned: string | null;
  energyIsEstimate: boolean;
};
export type NutritionItem = { calories: string; proteinG: string; carbsG: string; fatG: string; isEstimate?: boolean };
export type DailyRecord = { date: string; meals: { items: NutritionItem[] }[]; activities: ActivityRecord[] };
export type WeightRecord = { date: string; weightKg: string };

export type StatisticsDashboardData = {
  period: StatisticsPeriod;
  coverage: { mealDays: number; rangeDays: number };
  averages: NutritionTotals | null;
  dailyNutrition: { date: string; hasMeals: boolean; estimatedItemCount: number; totals: NutritionTotals | null }[];
  dailyActivity: { date: string; hasActivityRecords: boolean; sessionCount: number; knownDurationMinutes: number; runningDistanceKm: string; byType: Record<ActivityKind, { count: number; durationMinutes: number }> }[];
  weight: {
    latest: WeightRecord | null;
    previous: WeightRecord | null;
    changeKg: string | null;
    targetWeightKg: string | null;
    measurements: WeightRecord[];
  };
  activities: {
    sessionCount: number;
    knownDurationMinutes: number;
    byType: Record<ActivityKind, { count: number; durationMinutes: number }>;
    runningCount: number;
    runningDistanceKm: string;
    runsWithDistance: number;
    pacedRuns: number;
    averageRunningPace: string | null;
    recordedBurnEstimates: { calories: string | null; count: number };
  };
};

const emptyActivityGroups = (): Record<ActivityKind, { count: number; durationMinutes: number }> => ({
  RUN: { count: 0, durationMinutes: 0 }, TENNIS: { count: 0, durationMinutes: 0 },
  GYM: { count: 0, durationMinutes: 0 }, BODYWEIGHT: { count: 0, durationMinutes: 0 },
});

function averageNutrition(days: readonly NutritionTotals[]): NutritionTotals | null {
  if (days.length === 0) return null;
  const totals = days.reduce((acc, value) => ({
    calories: acc.calories.plus(value.calories), proteinG: acc.proteinG.plus(value.proteinG),
    carbsG: acc.carbsG.plus(value.carbsG), fatG: acc.fatG.plus(value.fatG),
  }), { calories: new Decimal(0), proteinG: new Decimal(0), carbsG: new Decimal(0), fatG: new Decimal(0) });
  return {
    calories: totals.calories.div(days.length).toDecimalPlaces(1).toString(),
    proteinG: totals.proteinG.div(days.length).toDecimalPlaces(1).toString(),
    carbsG: totals.carbsG.div(days.length).toDecimalPlaces(1).toString(),
    fatG: totals.fatG.div(days.length).toDecimalPlaces(1).toString(),
  };
}

function paceFromTotals(durationSeconds: Decimal, distanceKm: Decimal): string | null {
  if (!durationSeconds.greaterThan(0) || !distanceKm.greaterThan(0)) return null;
  const totalSeconds = durationSeconds.div(distanceKm).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function activitySeconds(activity: ActivityRecord): Decimal | null {
  const exact = activity.durationSeconds;
  if (exact != null) return Number.isSafeInteger(exact) && exact > 0 && exact <= 86_400 ? new Decimal(exact) : null;
  const minutes = activity.durationMinutes;
  return minutes != null && Number.isInteger(minutes) && minutes > 0 && minutes <= 1440 ? new Decimal(minutes).times(60) : null;
}

function positiveDecimal(value: string | null): Decimal | null {
  if (value === null) return null;
  try {
    const decimal = new Decimal(value);
    return decimal.isFinite() && decimal.greaterThan(0) ? decimal : null;
  } catch {
    return null;
  }
}

export function aggregateStatistics(input: {
  period: StatisticsPeriod;
  dailyRecords: readonly DailyRecord[];
  weightsInRange: readonly WeightRecord[];
  latestWeights: readonly WeightRecord[];
  targetWeightKg?: string | null;
}): StatisticsDashboardData {
  const byDate = new Map(input.dailyRecords.map((record) => [record.date, record]));
  const dailyNutrition: StatisticsDashboardData["dailyNutrition"] = [];
  const dailyActivity: StatisticsDashboardData["dailyActivity"] = [];
  const mealDayTotals: NutritionTotals[] = [];
  for (let offset = 0; offset < input.period.dayCount; offset++) {
    const date = shiftCalendarDate(input.period.startDate, offset);
    if (!date) continue;
    const record = byDate.get(date);
    const hasMeals = (record?.meals.length ?? 0) > 0;
    const totals = hasMeals ? dailyNutritionTotals(record!.meals) : null;
    if (totals) mealDayTotals.push(totals);
    dailyNutrition.push({ date, hasMeals, estimatedItemCount: record?.meals.reduce((n, meal) => n + meal.items.filter((item) => item.isEstimate).length, 0) ?? 0, totals });
    const activityTypes = emptyActivityGroups();
    let dailyRunDistance = new Decimal(0);
    let durationSeconds = new Decimal(0);
    for (const activity of record?.activities ?? []) {
      activityTypes[activity.type].count++;
      const seconds = activitySeconds(activity);
      if (seconds) { activityTypes[activity.type].durationMinutes += seconds.toNumber(); durationSeconds = durationSeconds.plus(seconds); }
      if (activity.type === "RUN") {
        const distance = positiveDecimal(activity.distanceKm);
        if (distance) dailyRunDistance = dailyRunDistance.plus(distance);
      }
    }
    const activities = record?.activities ?? [];
    for (const group of Object.values(activityTypes)) group.durationMinutes = new Decimal(group.durationMinutes).div(60).toDecimalPlaces(1).toNumber();
    dailyActivity.push({ date, hasActivityRecords: activities.length > 0, sessionCount: activities.length,
      knownDurationMinutes: durationSeconds.div(60).toDecimalPlaces(1).toNumber(), runningDistanceKm: dailyRunDistance.toDecimalPlaces(3).toString(), byType: activityTypes });
  }

  const byType = emptyActivityGroups();
  let totalDuration = new Decimal(0);
  let runningDistance = new Decimal(0);
  let pacedDurationSeconds = new Decimal(0);
  let pacedDistance = new Decimal(0);
  let estimatedBurn = new Decimal(0);
  let sessionCount = 0;
  let runningCount = 0;
  let runsWithDistance = 0;
  let pacedRuns = 0;
  let estimatedBurnCount = 0;
  for (const record of input.dailyRecords) {
    for (const activity of record.activities) {
      sessionCount++;
      byType[activity.type].count++;
      const seconds = activitySeconds(activity);
      if (seconds) { byType[activity.type].durationMinutes += seconds.toNumber(); totalDuration = totalDuration.plus(seconds); }
      if (activity.type === "RUN") {
        runningCount++;
        const distance = positiveDecimal(activity.distanceKm);
        const validDuration = seconds !== null;
        if (distance) {
          runningDistance = runningDistance.plus(distance);
          runsWithDistance++;
        }
        if (distance && validDuration) {
          pacedDurationSeconds = pacedDurationSeconds.plus(seconds!);
          pacedDistance = pacedDistance.plus(distance);
          pacedRuns++;
        }
      }
      if (activity.caloriesBurned !== null && activity.energyIsEstimate) {
        try {
          const calories = new Decimal(activity.caloriesBurned);
          if (calories.isFinite() && calories.greaterThanOrEqualTo(0)) {
            estimatedBurn = estimatedBurn.plus(calories);
            estimatedBurnCount++;
          }
        } catch {
          // Malformed legacy values are ignored instead of breaking the dashboard.
        }
      }
    }
  }

  const latest = input.latestWeights[0] ?? null;
  for (const group of Object.values(byType)) group.durationMinutes = new Decimal(group.durationMinutes).div(60).toDecimalPlaces(1).toNumber();
  const previous = input.latestWeights[1] ?? null;
  const changeKg = latest && previous ? new Decimal(latest.weightKg).minus(previous.weightKg).toDecimalPlaces(2).toString() : null;
  const pace = pacedRuns > 0 ? paceFromTotals(pacedDurationSeconds, pacedDistance) : null;

  return {
    period: input.period,
    coverage: { mealDays: mealDayTotals.length, rangeDays: input.period.dayCount },
    averages: averageNutrition(mealDayTotals),
    dailyNutrition,
    dailyActivity,
    weight: { latest, previous, changeKg, targetWeightKg: input.targetWeightKg ?? null, measurements: [...input.weightsInRange] },
    activities: {
      sessionCount,
      knownDurationMinutes: totalDuration.div(60).toDecimalPlaces(1).toNumber(),
      byType,
      runningCount,
      runningDistanceKm: runningDistance.toDecimalPlaces(3).toString(),
      runsWithDistance,
      pacedRuns,
      averageRunningPace: pace,
      recordedBurnEstimates: { calories: estimatedBurnCount ? estimatedBurn.toDecimalPlaces(2).toString() : null, count: estimatedBurnCount },
    },
  };
}
