import "dotenv/config";

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { createStatisticsService } from "./server";

describe("statistics read service on the isolated test database", () => {
  let db: PrismaClient;
  let userA: string;
  let userB: string;
  let serviceA: ReturnType<typeof createStatisticsService>;
  let serviceB: ReturnType<typeof createStatisticsService>;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) });
    await db.$connect();
    userA = `stats-${randomUUID()}`;
    userB = `stats-${randomUUID()}`;
    await db.user.createMany({ data: [{ id: userA, timeZone: "Europe/Berlin" }, { id: userB, timeZone: "Europe/Berlin" }] });
    const day = new Date("2026-04-09T00:00:00.000Z");
    await Promise.all([
      db.dailyLog.create({
        data: {
          userId: userA, date: day,
          meals: { create: { name: "User A meal", items: { create: { name: "Food A", quantity: "1", unit: "piece", calories: "100", proteinG: "5", carbsG: "10", fatG: "2" } } } },
          activities: { create: { userId: userA, source: "STRAVA", externalActivityId: `stats-${randomUUID()}`, type: "RUN", durationMinutes: 30, durationSeconds: 1799, elapsedDurationSeconds: 1900, distanceKm: "5" } },
        },
      }),
      db.dailyLog.create({
        data: {
          userId: userB, date: day,
          meals: { create: { name: "User B meal", items: { create: { name: "Food B", quantity: "1", unit: "piece", calories: "999", proteinG: "9", carbsG: "99", fatG: "9" } } } },
        },
      }),
      db.weightEntry.create({ data: { userId: userA, date: day, weightKg: "70.00" } }),
      db.weightEntry.create({ data: { userId: userB, date: day, weightKg: "99.00" } }),
    ]);
    await db.userGoals.create({ data: { userId: userA, targetWeightKg: "68.50" } });
    serviceA = createStatisticsService(db, () => db.user.findUnique({ where: { id: userA }, select: { id: true, timeZone: true } }));
    serviceB = createStatisticsService(db, () => db.user.findUnique({ where: { id: userB }, select: { id: true, timeZone: true } }));
  });

  afterAll(async () => { await db?.$disconnect(); });

  it("scopes all analytics to the resolved user and performs read-only queries", async () => {
    const userIds = [userA, userB];
    const before = {
      logs: await db.dailyLog.count({ where: { userId: { in: userIds } } }),
      meals: await db.meal.count({ where: { dailyLog: { userId: { in: userIds } } } }),
      weights: await db.weightEntry.count({ where: { userId: { in: userIds } } }),
      activities: await db.activity.count({ where: { userId: { in: userIds } } }),
    };
    const [resultA, resultB] = await Promise.all([
      serviceA.getDashboard("7d", new Date("2026-04-10T12:00:00.000Z")),
      serviceB.getDashboard("7d", new Date("2026-04-10T12:00:00.000Z")),
    ]);
    expect(resultA.ok).toBe(true);
    expect(resultB.ok).toBe(true);
    if (resultA.ok && resultB.ok) {
      expect(resultA.value.coverage.mealDays).toBe(1);
      expect(resultA.value.averages?.calories).toBe("100");
      expect(resultA.value.activities.runningDistanceKm).toBe("5");
      expect(resultA.value.activities.sessionCount).toBe(1);
      expect(resultA.value.activities.knownDurationMinutes).toBe(30);
      expect(resultA.value.activities.averageRunningPace).toBe("6:00");
      expect(resultA.value.weight.latest?.weightKg).toBe("70");
      expect(resultA.value.weight.targetWeightKg).toBe("68.5");
      expect(resultB.value.averages?.calories).toBe("999");
      expect(resultB.value.activities.sessionCount).toBe(0);
      expect(resultB.value.weight.latest?.weightKg).toBe("99");
      expect(resultB.value.weight.targetWeightKg).toBeNull();
    }
    expect({
      logs: await db.dailyLog.count({ where: { userId: { in: userIds } } }),
      meals: await db.meal.count({ where: { dailyLog: { userId: { in: userIds } } } }),
      weights: await db.weightEntry.count({ where: { userId: { in: userIds } } }),
      activities: await db.activity.count({ where: { userId: { in: userIds } } }),
    }).toEqual(before);
  });
});
