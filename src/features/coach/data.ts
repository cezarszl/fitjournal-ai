import type { DailyJournal } from "@/features/journal/service";
import type { GoalsView } from "@/features/goals/service";
import type { StatisticsDashboardData } from "@/features/statistics/aggregate";

export function serializeDailyCoachInput(day: DailyJournal, goals: GoalsView | null) {
  return {
    date: day.date,
    foodRecorded: day.meals.length > 0,
    foodLoggingCompleteness: "unknown; saved meals do not confirm that the entire day's intake was recorded",
    activityLoggingCompleteness: "unknown; saved activities do not confirm that all exercise was recorded",
    nutritionTotals: day.meals.length ? day.totals : null,
    meals: day.meals.map((meal) => ({ name: meal.name, items: meal.items.map((item) => ({
      name: item.name, consumedQuantity: item.quantity, unit: item.unit,
      nutritionTotals: { caloriesKcal: item.calories, proteinG: item.proteinG, carbohydratesG: item.carbsG, fatG: item.fatG },
      isEstimate: item.isEstimate,
    })) })),
    activities: day.activities.map((item) => ({ type: item.type, source: item.source, durationMinutes: item.durationMinutes, movingDurationSeconds: item.durationSeconds, elapsedDurationSeconds: item.elapsedDurationSeconds, distanceKm: item.distanceKm, caloriesBurned: item.caloriesBurned, caloriesAreEstimate: item.energyIsEstimate })),
    weightKg: day.weight?.weightKg ?? null,
    goals,
  };
}

export function serializeWeeklyCoachInput(stats: StatisticsDashboardData, goals: GoalsView | null) {
  return {
    range: { startDate: stats.period.startDate, endDate: stats.period.endDate, days: 7 },
    foodCoverage: { daysWithMeals: stats.coverage.mealDays, totalDays: stats.coverage.rangeDays },
    foodLoggingCompleteness: "unknown for each date; saved meals do not confirm that the day's intake was complete",
    averageNutritionOnRecordedDays: stats.averages,
    dailyNutrition: stats.dailyNutrition.map((day) => ({ date: day.date, hasMeals: day.hasMeals, totals: day.totals, estimatedFoodItems: day.estimatedItemCount })),
    activity: { sessions: stats.activities.sessionCount, knownDurationMinutes: stats.activities.knownDurationMinutes, byType: stats.activities.byType, runningDistanceKm: stats.activities.runningDistanceKm, averagePaceMinPerKm: stats.activities.averageRunningPace, pacedRunCount: stats.activities.pacedRuns },
    dailyActivity: stats.dailyActivity.map((day) => ({ date: day.date, hasActivityRecords: day.hasActivityRecords, sessionCount: day.sessionCount, knownDurationMinutes: day.knownDurationMinutes, runningDistanceKm: day.runningDistanceKm, byType: day.byType })),
    activityLoggingCompleteness: "unknown for dates without entries; missing activity records do not confirm inactivity",
    actualWeightMeasurements: stats.weight.measurements.map((measurement) => ({ date: measurement.date, weightKg: measurement.weightKg })),
    goals,
  };
}
