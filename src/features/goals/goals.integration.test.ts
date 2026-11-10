import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { createGoalsService } from "./service";

describe("user goals on the isolated test database", () => {
  let db: PrismaClient; let userA: string; let userB: string;
  let serviceA: ReturnType<typeof createGoalsService>; let serviceB: ReturnType<typeof createGoalsService>;
  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) }); await db.$connect();
    userA = `goals-${randomUUID()}`; userB = `goals-${randomUUID()}`;
    await db.user.createMany({ data: [{ id: userA }, { id: userB }] });
    serviceA = createGoalsService(db, () => db.user.findUnique({ where: { id: userA }, select: { id: true } }));
    serviceB = createGoalsService(db, () => db.user.findUnique({ where: { id: userB }, select: { id: true } }));
  });
  afterAll(async () => { await db?.$disconnect(); });
  it("reads without creating, saves partial targets for the resolved owner, and clears only that user's goals", async () => {
    expect(await serviceA.get()).toMatchObject({ ok: true, value: null });
    expect(await db.userGoals.count({ where: { userId: userA } })).toBe(0);
    const saved = await serviceA.save({ dailyCalories: "2200", dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: "70.25", weeklyRunningDistanceKm: null });
    expect(saved).toMatchObject({ ok: true, value: { dailyCalories: "2200", targetWeightKg: "70.25" } });
    expect(await serviceB.get()).toMatchObject({ ok: true, value: null });
    expect(await serviceB.save({ dailyCalories: null, dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null })).toMatchObject({ ok: true, value: null });
    expect(await db.userGoals.count({ where: { userId: userA } })).toBe(1);
    await serviceA.save({ dailyCalories: null, dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null });
    expect(await db.userGoals.count({ where: { userId: userA } })).toBe(0);
  });
});
