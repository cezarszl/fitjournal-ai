import "dotenv/config";

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Prisma, PrismaClient } from "@/generated/prisma/client";
import { createJournalService, type Result } from "./service";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";

const item = {
  name: "Oats",
  quantity: "80",
  unit: "g",
  calories: "311.20",
  proteinG: "13.52",
  carbsG: "53.04",
  fatG: "5.52",
};

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.value;
}

function errorCodeOf<T>(result: Result<T>) {
  if (result.ok) throw new Error("Expected an error");
  return result.error.code;
}

describe("journal service on the isolated test database", () => {
  let db: PrismaClient;
  let userA: string;
  let userB: string;
  let serviceA: ReturnType<typeof createJournalService>;
  let serviceB: ReturnType<typeof createJournalService>;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) });
    await db.$connect();
    userA = `test-${randomUUID()}`;
    userB = `test-${randomUUID()}`;
    await db.user.createMany({
      data: [{ id: userA, timeZone: "Europe/Berlin" }, { id: userB, timeZone: "Europe/Berlin" }],
    });
    serviceA = createJournalService(db, () => db.user.findUnique({ where: { id: userA }, select: { id: true, timeZone: true } }));
    serviceB = createJournalService(db, () => db.user.findUnique({ where: { id: userB }, select: { id: true, timeZone: true } }));
  });

  afterAll(async () => {
    await db?.$disconnect();
  });

  it("replaces meal items atomically on update and removes them on delete", async () => {
    const created = valueOf(await serviceA.createMeal({ date: "2027-01-02", name: "Breakfast", items: [item] }));
    expect(created.totals.calories).toBe("311.2");

    const updated = valueOf(await serviceA.updateMeal({
      id: created.id,
      date: "2027-01-02",
      name: "Revised breakfast",
      items: [{ ...item, name: "Banana", quantity: "1", unit: "piece", calories: "105.00" }],
    }));
    expect(updated.items).toHaveLength(1);
    expect(updated.items[0].name).toBe("Banana");
    expect(updated.totals.calories).toBe("105");

    const day = valueOf(await serviceA.getDailyJournal({ date: "2027-01-02" }));
    expect(day.totals.calories).toBe("105");
    expect(day.meals).toHaveLength(1);

    valueOf(await serviceA.deleteMeal({ id: created.id }));
    expect(valueOf(await serviceA.getDailyJournal({ date: "2027-01-02" })).meals).toHaveLength(0);
    expect(await db.mealItem.count({ where: { mealId: created.id } })).toBe(0);
  });

  it("creates one DailyLog when two meals arrive concurrently for one date", async () => {
    const [first, second] = await Promise.all([
      serviceA.createMeal({ date: "2027-01-03", name: "First", items: [item] }),
      serviceA.createMeal({ date: "2027-01-03", name: "Second", items: [item] }),
    ]);
    valueOf(first);
    valueOf(second);
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date("2027-01-03T00:00:00Z") } })).toBe(1);
    expect(valueOf(await serviceA.getDailyJournal({ date: "2027-01-03" })).meals).toHaveLength(2);
  });

  it("keeps reads, updates, and deletes within the server-resolved user", async () => {
    const meal = valueOf(await serviceA.createMeal({ date: "2027-02-01", name: "Private", items: [item] }));
    const activity = valueOf(await serviceA.createActivity({ date: "2027-02-01", type: "RUN", durationMinutes: 30 }));
    const weight = valueOf(await serviceA.createWeight({ date: "2027-02-01", weightKg: "75.00" }));

    expect(errorCodeOf(await serviceB.updateMeal({ id: meal.id, date: "2027-02-01", name: "Stolen", items: [item] }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await serviceB.deleteMeal({ id: meal.id }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await serviceB.updateActivity({ id: activity.id, date: "2027-02-01", type: "RUN" }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await serviceB.deleteActivity({ id: activity.id }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await serviceB.updateWeight({ id: weight.id, date: "2027-02-01", weightKg: "60" }))).toBe("NOT_FOUND");
    expect(errorCodeOf(await serviceB.deleteWeight({ id: weight.id }))).toBe("NOT_FOUND");
    expect(valueOf(await serviceB.getDailyJournal({ date: "2027-02-01" })).meals).toHaveLength(0);
    expect(valueOf(await serviceB.getWeightHistory())).toHaveLength(0);
    expect(errorCodeOf(await serviceA.createMeal({ date: "2027-02-01", name: "Invalid", items: [item], userId: userB }))).toBe("VALIDATION");

    expect(valueOf(await serviceA.getDailyJournal({ date: "2027-02-01" })).activities).toHaveLength(1);
    valueOf(await serviceA.deleteActivity({ id: activity.id }));
    valueOf(await serviceA.deleteWeight({ id: weight.id }));
  });

  it("enforces one weight entry per user and date, including date changes", async () => {
    const first = valueOf(await serviceA.createWeight({ date: "2027-03-01", weightKg: "74.50" }));
    const weightOnlyDay = valueOf(await serviceA.getDailyJournal({ date: "2027-03-01" }));
    expect(weightOnlyDay.meals).toHaveLength(0);
    expect(weightOnlyDay.weight?.id).toBe(first.id);
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date("2027-03-01T00:00:00Z") } })).toBe(0);
    expect(errorCodeOf(await serviceA.createWeight({ date: "2027-03-01", weightKg: "73.00" }))).toBe("CONFLICT");
    const second = valueOf(await serviceA.createWeight({ date: "2027-03-02", weightKg: "74.40" }));
    expect(errorCodeOf(await serviceA.updateWeight({ id: second.id, date: "2027-03-01", weightKg: "74.40" }))).toBe("CONFLICT");
    expect(valueOf(await serviceA.getWeightHistory()).filter((entry) => entry.id === first.id || entry.id === second.id)).toHaveLength(2);
    expect(valueOf(await serviceA.getWeightHistory()).find((entry) => entry.id === second.id)?.date).toBe("2027-03-02");
    expect(valueOf(await serviceA.getWeightHistory()).filter((entry) => entry.id === first.id || entry.id === second.id).map((entry) => entry.date)).toEqual(["2027-03-02", "2027-03-01"]);
  });

  it("deleting weight leaves its DailyLog and meals intact", async () => {
    const date = "2027-03-08";
    const meal = valueOf(await serviceA.createMeal({ date, name: "Dinner", items: [item] }));
    const weight = valueOf(await serviceA.createWeight({ date, weightKg: "73.00" }));
    valueOf(await serviceA.deleteWeight({ id: weight.id }));
    const day = valueOf(await serviceA.getDailyJournal({ date }));
    expect(day.weight).toBeNull();
    expect(day.meals.map((entry) => entry.id)).toContain(meal.id);
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date(`${date}T00:00:00Z`) } })).toBe(1);
  });

  it("updates activities and weight without moving unrelated entries", async () => {
    const activity = valueOf(await serviceA.createActivity({ date: "2027-03-10", type: "GYM", durationMinutes: 45 }));
    const weight = valueOf(await serviceA.createWeight({ date: "2027-03-10", weightKg: "73.50" }));

    const updatedActivity = valueOf(await serviceA.updateActivity({
      id: activity.id,
      date: "2027-03-11",
      type: "BODYWEIGHT",
      durationMinutes: 30,
    }));
    const updatedWeight = valueOf(await serviceA.updateWeight({ id: weight.id, date: "2027-03-10", weightKg: "73.25" }));
    expect(updatedActivity.date).toBe("2027-03-11");
    expect(updatedWeight.weightKg).toBe("73.25");

    const originalDay = valueOf(await serviceA.getDailyJournal({ date: "2027-03-10" }));
    expect(originalDay.activities).toHaveLength(0);
    expect(originalDay.weight?.weightKg).toBe("73.25");
    expect(valueOf(await serviceA.getDailyJournal({ date: "2027-03-11" })).activities).toHaveLength(1);

    valueOf(await serviceA.deleteActivity({ id: activity.id }));
    valueOf(await serviceA.deleteWeight({ id: weight.id }));
  });

  it("rolls back a new day when meal creation fails inside the transaction", async () => {
    const faultyDb = new Proxy(db, {
      get(target, key) {
        if (key !== "$transaction") return Reflect.get(target, key, target);
        return (work: (tx: Prisma.TransactionClient) => Promise<unknown>) => target.$transaction(async (tx) => {
          const faultyTx = new Proxy(tx, {
            get(transaction, model) {
              if (model !== "meal") return Reflect.get(transaction, model, transaction);
              return new Proxy(transaction.meal, {
                get(delegate, operation) {
                  if (operation === "create") return async () => { throw new Error("Injected database failure"); };
                  return Reflect.get(delegate, operation, delegate);
                },
              });
            },
          });
          return work(faultyTx);
        });
      },
    }) as PrismaClient;
    const faultyService = createJournalService(faultyDb, () => db.user.findUnique({ where: { id: userA }, select: { id: true, timeZone: true } }));

    expect(errorCodeOf(await faultyService.createMeal({ date: "2027-04-01", name: "Rollback", items: [item] }))).toBe("DATABASE");
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date("2027-04-01T00:00:00Z") } })).toBe(0);
  });

  it("rejects an event timestamp on the wrong local journal date", async () => {
    const result = await serviceA.createActivity({
      date: "2027-05-01",
      type: "RUN",
      startedAt: "2027-04-30T21:00:00Z",
    });
    expect(errorCodeOf(result)).toBe("VALIDATION");
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date("2027-05-01T00:00:00Z") } })).toBe(0);
  });

  it("saves multiple approved entries in one transaction", async () => {
    const date = "2027-06-01";
    const result = valueOf(await serviceA.createEntriesAtomically({
      date,
      meals: [{ date, name: "Breakfast", items: [item] }, { date, name: "Lunch", items: [item] }],
      activities: [{ date, type: "RUN", durationMinutes: 30, distanceKm: "5" }],
    }));
    expect(result.meals).toHaveLength(2);
    expect(result.activities).toHaveLength(1);
    const day = valueOf(await serviceA.getDailyJournal({ date }));
    expect(day.meals).toHaveLength(2);
    expect(day.activities).toHaveLength(1);
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date(`${date}T00:00:00Z`) } })).toBe(1);
  });

  it("rolls back all entries when a later item fails inside approval", async () => {
    const date = "2027-06-02";
    const faultyDb = new Proxy(db, {
      get(target, key) {
        if (key !== "$transaction") return Reflect.get(target, key, target);
        return (work: (tx: Prisma.TransactionClient) => Promise<unknown>) => target.$transaction(async (tx) => {
          const faultyTx = new Proxy(tx, {
            get(transaction, model) {
              if (model !== "activity") return Reflect.get(transaction, model, transaction);
              return new Proxy(transaction.activity, {
                get(delegate, operation) {
                  if (operation === "create") return async () => { throw new Error("Injected activity failure"); };
                  return Reflect.get(delegate, operation, delegate);
                },
              });
            },
          });
          return work(faultyTx);
        });
      },
    }) as PrismaClient;
    const faultyService = createJournalService(faultyDb, () => db.user.findUnique({ where: { id: userA }, select: { id: true, timeZone: true } }));
    expect(errorCodeOf(await faultyService.createEntriesAtomically({ date, meals: [{ date, name: "Breakfast", items: [item] }], activities: [{ date, type: "RUN" }] }))).toBe("DATABASE");
    expect(await db.dailyLog.count({ where: { userId: userA, date: new Date(`${date}T00:00:00Z`) } })).toBe(0);
  });
});
