import { afterEach, describe, expect, it, vi } from "vitest";
import { requestStravaSync } from "./sync-jobs";

function mockDatabase({ checkpoint = null as Date | null, active = null as Record<string, unknown> | null } = {}) {
  const tx = {
    stravaSyncState: { upsert: vi.fn().mockResolvedValue({ lastCompletedThrough: checkpoint }) },
    $queryRaw: vi.fn().mockResolvedValue([]),
    stravaSyncJob: {
      findFirst: vi.fn().mockResolvedValue(active),
      create: vi.fn(async ({ data }) => ({ id: "job-new", status: "QUEUED", retryAt: null, leaseUntil: null, ...data })),
      update: vi.fn(async ({ where, data }) => ({ id: where.id, status: "QUEUED", retryAt: null, leaseUntil: null, enqueueSequence: 1, ...data })),
    },
  };
  const db = {
    stravaConnection: { findUnique: vi.fn().mockResolvedValue({ userId: "owner" }) },
    $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    stravaSyncJob: { update: vi.fn(async ({ where }) => ({ id: where.id, enqueueSequence: 1 })) },
  };
  return { db, tx };
}

describe("durable Strava login sync scheduling", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("does not schedule before the configured start date or without a connection", async () => {
    vi.stubEnv("STRAVA_IMPORT_START_DATE", "2026-11-12");
    const early = mockDatabase();
    const publish = vi.fn();
    expect(await requestStravaSync(early.db as never, "owner", "LOGIN", publish, new Date("2026-11-11T22:30:00Z"))).toEqual({ state: "before-start" });
    expect(early.db.$transaction).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();

    const disconnected = mockDatabase();
    disconnected.db.stravaConnection.findUnique.mockResolvedValue(null);
    expect(await requestStravaSync(disconnected.db as never, "owner", "LOGIN", publish, new Date("2026-11-13T10:00:00Z"))).toEqual({ state: "disconnected" });
    expect(disconnected.db.$transaction).not.toHaveBeenCalled();
  });

  it("creates a bounded job from the Berlin start boundary on first sync", async () => {
    vi.stubEnv("STRAVA_IMPORT_START_DATE", "2026-11-12");
    const { db, tx } = mockDatabase();
    const publish = vi.fn().mockResolvedValue(undefined);
    const result = await requestStravaSync(db as never, "owner", "LOGIN", publish, new Date("2026-11-13T10:00:00Z"));
    expect(result).toMatchObject({ state: "queued", jobId: "job-new" });
    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.stravaSyncJob.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      userId: "owner", trigger: "LOGIN", scanAfter: new Date("2026-11-11T23:00:00Z"), scanUntil: new Date("2026-11-13T10:00:00Z"),
    }) });
    expect(publish).toHaveBeenCalledWith("job-new", 1, 0);
  });

  it("uses a 30-day delayed-upload overlap but catches up to the new login time", async () => {
    vi.stubEnv("STRAVA_IMPORT_START_DATE", "2026-11-12");
    const checkpoint = new Date("2026-12-20T09:00:00Z");
    const { db, tx } = mockDatabase({ checkpoint });
    const publish = vi.fn().mockResolvedValue(undefined);
    await requestStravaSync(db as never, "owner", "LOGIN", publish, new Date("2027-02-20T09:00:00Z"));
    expect(tx.stravaSyncJob.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      scanAfter: new Date("2026-11-20T09:00:00Z"), scanUntil: new Date("2027-02-20T09:00:00Z"),
    }) });
  });

  it("coalesces concurrent login triggers onto the existing active job", async () => {
    vi.stubEnv("STRAVA_IMPORT_START_DATE", "2026-11-12");
    const active = { id: "job-existing", status: "QUEUED", retryAt: null, leaseUntil: null, enqueueSequence: 0 };
    const { db, tx } = mockDatabase({ active });
    const publish = vi.fn().mockResolvedValue(undefined);
    const result = await requestStravaSync(db as never, "owner", "LOGIN", publish, new Date("2026-11-13T10:00:00Z"));
    expect(result).toMatchObject({ state: "queued", jobId: "job-existing" });
    expect(tx.stravaSyncJob.create).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledWith("job-existing", 1, 0);
  });
});
