import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { createJournalService } from "@/features/journal/service";

describe("Strava import persistence on isolated test database", () => {
  let db: PrismaClient; let userId: string; let otherUserId: string; let journal: ReturnType<typeof createJournalService>; let otherJournal: ReturnType<typeof createJournalService>;
  const externalActivityId = randomUUID().replace(/\D/g, "").padEnd(16, "7").slice(0, 16);
  const draft = { externalActivityId, type: "RUN", date: "2026-03-29", startedAt: "2026-03-28T23:30:00.000Z", durationSeconds: 1799, durationMinutes: 30, elapsedDurationSeconds: 1935, distanceKm: "5.235", elevationGainM: "54.25", sourceName: "Test run", sourceActivityType: "Run", sourceSportType: "TrailRun", sourceUpdatedAt: "2026-03-29T01:00:00.000Z", confirmPossibleDuplicate: false } as const;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) }); await db.$connect();
    userId = `strava-import-${randomUUID()}`; otherUserId = `strava-import-other-${randomUUID()}`;
    await db.user.createMany({ data: [{ id: userId, timeZone: "Europe/Berlin" }, { id: otherUserId, timeZone: "Europe/Berlin" }] });
    const resolveA = () => db.user.findUnique({ where: { id: userId }, select: { id: true, timeZone: true } });
    const resolveB = () => db.user.findUnique({ where: { id: otherUserId }, select: { id: true, timeZone: true } });
    journal = createJournalService(db, resolveA); otherJournal = createJournalService(db, resolveB);
  });
  afterAll(async () => { await db?.$disconnect(); });

  it("imports idempotently with Berlin date and exact moving seconds, scopes ownership, and tombstones deletion", async () => {
    const [first, concurrent] = await Promise.all([journal.importStravaActivity(draft), journal.importStravaActivity(draft)]);
    expect([first.ok, concurrent.ok].filter(Boolean)).toHaveLength(1);
    const saved = await db.activity.findUnique({ where: { userId_externalActivityId: { userId, externalActivityId } } });
    expect(saved).toMatchObject({ source: "STRAVA", durationSeconds: 1799, elapsedDurationSeconds: 1935, externalActivityId, userId, caloriesBurned: null });
    const day = await journal.getDailyJournal({ date: draft.date });
    expect(day).toMatchObject({ ok: true, value: { activities: [{ source: "STRAVA", durationSeconds: 1799, date: "2026-03-29" }] } });
    expect((await otherJournal.getStravaImportStates([externalActivityId]))).toMatchObject({ ok: true, value: {} });
    await journal.deleteActivity({ id: saved!.id });
    expect(await journal.getStravaImportStates([externalActivityId])).toMatchObject({ ok: true, value: { [externalActivityId]: "DELETED" } });
    expect(await journal.getDailyJournal({ date: draft.date })).toMatchObject({ ok: true, value: { activities: [] } });
    expect(await journal.importStravaActivity(draft)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    await journal.restoreDeletedStravaActivity({ externalActivityId });
    expect(await journal.getDailyJournal({ date: draft.date })).toMatchObject({ ok: true, value: { activities: [{ source: "STRAVA" }] } });
  });

  it("detects likely manual duplicates and requires explicit confirmation", async () => {
    const confirmedExternalActivityId = `${externalActivityId.slice(0, 15)}${externalActivityId.endsWith("8") ? "9" : "8"}`;
    const manual = await journal.createActivity({ date: draft.date, type: "RUN", startedAt: draft.startedAt, durationMinutes: 30, distanceKm: "5.25" });
    expect(manual.ok).toBe(true);
    expect(await journal.findPossibleManualDuplicate(draft)).toMatchObject({ ok: true, value: { id: manual.ok ? manual.value.id : "" } });
    expect(await journal.importStravaActivity({ ...draft, externalActivityId: confirmedExternalActivityId })).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    const confirmed = await journal.importStravaActivity({ ...draft, externalActivityId: confirmedExternalActivityId, confirmPossibleDuplicate: true });
    expect(confirmed, confirmed.ok ? undefined : JSON.stringify(confirmed.error)).toMatchObject({ ok: true, value: { source: "STRAVA" } });
  });
});
