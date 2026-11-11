import "server-only";

import type { PrismaClient, StravaSyncJob } from "@/generated/prisma/client";
import { createJournalService } from "@/features/journal/service";
import { mapStravaActivity } from "./import-mapping";
import { isEligibleStravaJournalDate } from "./import-window";
import { StravaApiError } from "./http";
import { createStravaService } from "./service";
import { enqueue, syncLeaseMilliseconds, type SyncPublisher } from "./sync-jobs";

const maxActivitiesPerInvocation = 2;
const maxAttempts = 20;
const queueMessageSchema = (value: unknown): { jobId: string } => {
  if (!value || typeof value !== "object" || typeof (value as { jobId?: unknown }).jobId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test((value as { jobId: string }).jobId)) {
    throw new Error("Invalid Strava sync queue payload.");
  }
  return value as { jobId: string };
};

type Counts = Pick<StravaSyncJob,
  "importedCount" | "alreadyImportedCount" | "tombstonedCount" | "beforeStartCount" |
  "unsupportedCount" | "possibleDuplicateCount" | "failedCount">;

async function finish(db: PrismaClient, job: StravaSyncJob, status: "COMPLETED" | "PARTIAL_FAILED" | "FAILED" | "RECONNECT_REQUIRED", errorCode: string | null = null) {
  const completedAt = new Date();
  await db.$transaction(async (tx) => {
    await tx.stravaSyncJob.update({ where: { id: job.id }, data: {
      status, finishedAt: completedAt, leaseUntil: null, retryAt: null, lastErrorCode: errorCode,
    } });
    if (status === "COMPLETED") await tx.stravaSyncState.update({ where: { userId: job.userId }, data: {
      lastSuccessfulAt: completedAt, lastCompletedThrough: job.scanUntil,
    } });
  });
}

async function deferForCooldown(db: PrismaClient, job: StravaSyncJob, publish: SyncPublisher | undefined, cooldownUntil: string | null, code: string) {
  const fallbackSeconds = retrySeconds(job);
  const candidate = cooldownUntil ? new Date(cooldownUntil) : new Date(Date.now() + fallbackSeconds * 1000);
  const retryAt = Number.isNaN(candidate.valueOf()) || candidate <= new Date()
    ? new Date(Date.now() + fallbackSeconds * 1000)
    : candidate;
  await db.stravaSyncJob.update({ where: { id: job.id }, data: {
    status: "QUEUED", leaseUntil: null, retryAt, lastErrorCode: code,
  } });
  await enqueue(db, job.id, publish, Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000)));
}

function retrySeconds(job: StravaSyncJob): number {
  return Math.min(15 * 60, 30 * (2 ** Math.min(job.attemptCount, 5)));
}

/** A queue message contains only a job ID; owner and cursor are always reloaded from PostgreSQL. */
export async function processStravaSyncMessage(
  db: PrismaClient,
  message: unknown,
  publish?: SyncPublisher,
  now = new Date(),
): Promise<void> {
  const { jobId } = queueMessageSchema(message);
  const claim = await db.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<StravaSyncJob[]>`SELECT * FROM "StravaSyncJob" WHERE "id" = ${jobId} FOR UPDATE`;
    const current = rows[0];
    if (!current) return { job: null, claimed: false };
    if (["COMPLETED", "PARTIAL_FAILED", "FAILED", "RECONNECT_REQUIRED"].includes(current.status)) return { job: current, claimed: false };
    if (current.retryAt && current.retryAt > now) return { job: current, claimed: false };
    if (current.leaseUntil && current.leaseUntil > now) return { job: current, claimed: false };
    const job = await tx.stravaSyncJob.update({ where: { id: current.id }, data: {
      status: "RUNNING", attemptCount: { increment: 1 }, leaseUntil: new Date(now.getTime() + syncLeaseMilliseconds),
      startedAt: current.startedAt ?? now, lastErrorCode: null,
    } });
    return { job, claimed: true };
  });
  let job = claim.job;
  if (!job || ["COMPLETED", "PARTIAL_FAILED", "FAILED", "RECONNECT_REQUIRED"].includes(job.status)) return;
  if (!claim.claimed && job.status === "RUNNING") return;
  if (job.retryAt && job.retryAt > now) {
    await enqueue(db, job.id, publish, Math.max(1, Math.ceil((job.retryAt.getTime() - now.getTime()) / 1000)));
    return;
  }
  if (job.attemptCount >= maxAttempts) {
    await finish(db, job, "FAILED", "RETRY_LIMIT_REACHED");
    return;
  }

  const owner = await db.user.findUnique({ where: { id: job.userId }, select: { id: true, timeZone: true } });
  if (!owner) { await finish(db, job, "FAILED", "OWNER_MISSING"); return; }
  const connection = await db.stravaConnection.findUnique({ where: { userId: owner.id }, select: { userId: true } });
  if (!connection) { await finish(db, job, "RECONNECT_REQUIRED", "STRAVA_RECONNECT_REQUIRED"); return; }
  const resolveOwner = async () => owner;
  const strava = createStravaService(db as never, fetch, resolveOwner);
  const journal = createJournalService(db, async (client) => client.user.findUnique({ where: { id: job!.userId }, select: { id: true, timeZone: true } }));

  try {
    if (!job.pageLoaded) {
      const listed = await strava.activities(
        job.cursorPage,
        Math.floor(job.scanAfter.getTime() / 1000) - 1,
        Math.floor(job.scanUntil.getTime() / 1000),
      );
      const ids = listed.activities.map((activity) => activity.id);
      if (ids.length === 0) {
        await finish(db, job, job.failedCount > 0 ? "PARTIAL_FAILED" : "COMPLETED");
        return;
      }
      job = await db.stravaSyncJob.update({ where: { id: job.id }, data: {
        pageLoaded: true, pageActivityIds: ids, cursorIndex: 0, leaseUntil: new Date(Date.now() + syncLeaseMilliseconds),
      } });
      if (listed.rateLimit.isLimited) {
        await deferForCooldown(db, job, publish, listed.rateLimit.cooldownUntil, "RATE_LIMITED");
        return;
      }
    }

    let processed = 0;
    const advanceCurrent = async (counts: Partial<Counts>, cooldown?: { cooldownUntil: string | null; isLimited: boolean }) => {
      job = await advance(db, job as StravaSyncJob, counts);
      processed++;
      if (cooldown?.isLimited) await deferForCooldown(db, job, publish, cooldown.cooldownUntil, "RATE_LIMITED");
      return !!cooldown?.isLimited;
    };
    while (processed < maxActivitiesPerInvocation && job.cursorIndex < job.pageActivityIds.length) {
      const activityId = job.pageActivityIds[job.cursorIndex];
      const state = await journal.getStravaImportStates([activityId]);
      if (!state.ok) throw new Error("Could not verify Strava import state.");
      const known = state.value[activityId];
      if (known === "IMPORTED") {
        job = await advance(db, job, { alreadyImportedCount: 1 }); processed++; continue;
      }
      if (known === "DELETED") {
        job = await advance(db, job, { tombstonedCount: 1 }); processed++; continue;
      }

      const detailResult = await strava.activityDetailWithRate(activityId);
      const mapped = mapStravaActivity(detailResult.activity, owner.timeZone);
      if (!mapped.supported) {
        if (await advanceCurrent({ unsupportedCount: 1 }, detailResult.rateLimit)) return;
        continue;
      }
      if (!isEligibleStravaJournalDate(mapped.value.startedAt)) {
        if (await advanceCurrent({ beforeStartCount: 1 }, detailResult.rateLimit)) return;
        continue;
      }
      if (new Date(mapped.value.startedAt).getTime() > job.scanUntil.getTime()) {
        // The current snapshot does not include uploads or edits arriving after this sweep began.
        if (await advanceCurrent({}, detailResult.rateLimit)) return;
        continue;
      }

      const duplicate = await journal.findPossibleManualDuplicate({ ...mapped.value, confirmPossibleDuplicate: false });
      if (!duplicate.ok) throw new Error("Could not check for a possible manual duplicate.");
      if (duplicate.value) {
        job = await advancePossibleDuplicate(db, job, activityId);
        processed++;
        if (detailResult.rateLimit.isLimited) {
          await deferForCooldown(db, job, publish, detailResult.rateLimit.cooldownUntil, "RATE_LIMITED");
          return;
        }
        continue;
      }
      const imported = await journal.importStravaActivity({ ...mapped.value, confirmPossibleDuplicate: false });
      if (!imported.ok) {
        if (imported.error.code === "CONFLICT" && imported.error.message.includes("already imported")) {
          if (await advanceCurrent({ alreadyImportedCount: 1 }, detailResult.rateLimit)) return;
          continue;
        }
        if (imported.error.code === "CONFLICT" && imported.error.message.includes("previously deleted")) {
          if (await advanceCurrent({ tombstonedCount: 1 }, detailResult.rateLimit)) return;
          continue;
        }
        if (imported.error.code === "DATABASE") throw new Error("Temporary journal persistence failure.");
        if (await advanceCurrent({ failedCount: 1 }, detailResult.rateLimit)) return;
        continue;
      }
      if (await advanceCurrent({ importedCount: 1 }, detailResult.rateLimit)) return;
    }

    const pageConsumed = job.cursorIndex >= job.pageActivityIds.length;
    if (pageConsumed) {
      job = await db.stravaSyncJob.update({ where: { id: job.id }, data: {
        cursorPage: { increment: 1 }, cursorIndex: 0, pageLoaded: false, pageActivityIds: [],
      } });
    }
    job = await db.stravaSyncJob.update({ where: { id: job.id }, data: { status: "QUEUED", leaseUntil: null } });
    await enqueue(db, job.id, publish);
  } catch (error) {
    if ((error instanceof StravaApiError && (error.status === 401 || error.status === 403)) ||
      (error instanceof Error && /^(Strava authorization was revoked|Connect Strava before importing)/.test(error.message))) {
      await finish(db, job, "RECONNECT_REQUIRED", "STRAVA_RECONNECT_REQUIRED");
      return;
    }
    if (error instanceof StravaApiError && error.status === 404) {
      job = await advance(db, job, { failedCount: 1 });
    } else if (error instanceof StravaApiError && error.status === 429) {
      const retryAt = error.rateLimit.cooldownUntil ? new Date(error.rateLimit.cooldownUntil) : new Date(Date.now() + retrySeconds(job) * 1000);
      job = await db.stravaSyncJob.update({ where: { id: job.id }, data: {
        status: "QUEUED", leaseUntil: null, retryAt, lastErrorCode: "RATE_LIMITED",
      } });
      await enqueue(db, job.id, publish, Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000)));
      return;
    }
    const retryAt = new Date(Date.now() + retrySeconds(job) * 1000);
    job = await db.stravaSyncJob.update({ where: { id: job.id }, data: {
      status: "QUEUED", leaseUntil: null, retryAt, lastErrorCode: "TEMPORARY_FAILURE",
    } });
    await enqueue(db, job.id, publish, Math.ceil((retryAt.getTime() - Date.now()) / 1000));
  }
}

async function advance(db: PrismaClient, job: StravaSyncJob, counts: Partial<Counts>): Promise<StravaSyncJob> {
  return db.stravaSyncJob.update({ where: { id: job.id }, data: {
    cursorIndex: { increment: 1 }, ...Object.fromEntries(Object.entries(counts).map(([key, value]) => [key, { increment: value }])) as Partial<Record<keyof Counts, { increment: number }>>,
  } });
}

async function advancePossibleDuplicate(db: PrismaClient, job: StravaSyncJob, activityId: string): Promise<StravaSyncJob> {
  return db.stravaSyncJob.update({ where: { id: job.id }, data: {
    cursorIndex: { increment: 1 }, possibleDuplicateCount: { increment: 1 },
    ...(job.possibleDuplicateIds.length < 100 ? { possibleDuplicateIds: { push: activityId } } : {}),
  } });
}
