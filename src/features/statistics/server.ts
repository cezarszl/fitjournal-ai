import "server-only";

import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { fromDatabaseDate, isValidTimeZone, todayInTimeZone, toDatabaseDate } from "@/lib/dates/calendar-date";
import { prisma } from "@/lib/db/prisma";
import { aggregateStatistics, type DailyRecord, type WeightRecord } from "./aggregate";
import { statisticsPeriod, type StatisticsRange } from "./range";

type UserContext = { id: string; timeZone: string };
type ResolveUser = (db: PrismaClient) => Promise<UserContext | null>;
export type StatisticsResult<T> = { ok: true; value: T } | { ok: false; error: { message: string } };

function asWeightRecord(entry: { date: Date; weightKg: Prisma.Decimal }): WeightRecord {
  return { date: fromDatabaseDate(entry.date), weightKg: entry.weightKg.toString() };
}

export function createStatisticsService(
  db: PrismaClient,
  resolveUser: ResolveUser = (client) => client.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true, timeZone: true } }),
) {
  async function loadDashboard(range: StatisticsRange, requestedEndDate?: string, now = new Date()): Promise<StatisticsResult<ReturnType<typeof aggregateStatistics>>> {
    try {
      const user = await resolveUser(db);
      if (!user) return { ok: false, error: { message: "Run pnpm db:seed to create the local user." } };
      if (!isValidTimeZone(user.timeZone)) return { ok: false, error: { message: "The local user's timezone is invalid." } };
      const endDate = requestedEndDate ? fromDatabaseDate(toDatabaseDate(requestedEndDate)) : todayInTimeZone(user.timeZone, now);
      const period = statisticsPeriod(range, endDate);
      const dateWhere = { gte: toDatabaseDate(period.startDate), lte: toDatabaseDate(period.endDate) };
      const [logs, weightsInRange, latestWeights, goals] = await Promise.all([
        db.dailyLog.findMany({ where: { userId: user.id, date: dateWhere }, select: { date: true,
          meals: { select: { items: { select: { calories: true, proteinG: true, carbsG: true, fatG: true, isEstimate: true } } } },
          activities: { where: { deletedAt: null }, select: { type: true, durationMinutes: true, durationSeconds: true, distanceKm: true, caloriesBurned: true, energyIsEstimate: true } } }, orderBy: { date: "asc" } }),
        db.weightEntry.findMany({ where: { userId: user.id, date: dateWhere }, orderBy: { date: "asc" }, select: { date: true, weightKg: true } }),
        db.weightEntry.findMany({ where: { userId: user.id }, orderBy: { date: "desc" }, take: 2, select: { date: true, weightKg: true } }),
        db.userGoals.findUnique({ where: { userId: user.id }, select: { targetWeightKg: true } }),
      ]);
      const dailyRecords: DailyRecord[] = logs.map((log) => ({ date: fromDatabaseDate(log.date),
        meals: log.meals.map((meal) => ({ items: meal.items.map((item) => ({ calories: item.calories.toString(), proteinG: item.proteinG.toString(), carbsG: item.carbsG.toString(), fatG: item.fatG.toString(), isEstimate: item.isEstimate })) })),
        activities: log.activities.map((activity) => ({ type: activity.type, durationMinutes: activity.durationMinutes, durationSeconds: activity.durationSeconds, distanceKm: activity.distanceKm?.toString() ?? null, caloriesBurned: activity.caloriesBurned?.toString() ?? null, energyIsEstimate: activity.energyIsEstimate })) }));
      return { ok: true, value: aggregateStatistics({ period, dailyRecords, weightsInRange: weightsInRange.map(asWeightRecord), latestWeights: latestWeights.map(asWeightRecord), targetWeightKg: goals?.targetWeightKg?.toString() ?? null }) };
    } catch { return { ok: false, error: { message: "Statistics could not be loaded. Please try again." } }; }
  }
  return {
    getDashboard: (range: StatisticsRange, now = new Date()) => loadDashboard(range, undefined, now),
    getDashboardEndingOn: (range: StatisticsRange, endDate: string) => loadDashboard(range, endDate),
  };
}

export const statistics = createStatisticsService(prisma);
