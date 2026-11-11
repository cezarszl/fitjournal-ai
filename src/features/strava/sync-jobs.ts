import "server-only";

import type { PrismaClient, StravaSyncJob, StravaSyncTrigger } from "@/generated/prisma/client";
import { stravaImportStartInstant } from "./import-window";
import { publishStravaSyncJob } from "./sync-queue";

export type SyncPublisher = (jobId: string, sequence: number, delaySeconds?: number) => Promise<void>;
export type SyncRequestResult =
  | { state: "disconnected" | "before-start" }
  | { state: "queued" | "running"; jobId: string; dispatchError?: boolean };

const activeStatuses = ["QUEUED", "RUNNING"] as const;
const leaseMilliseconds = 3 * 60_000;
const delayedUploadOverlapMilliseconds = 30 * 24 * 60 * 60_000;

/** Called only from a verified sign-in hook or an owner-authorized sync action. */
export async function requestStravaSync(
  db: PrismaClient,
  userId: string,
  trigger: StravaSyncTrigger,
  publish: SyncPublisher = publishStravaSyncJob,
  now = new Date(),
): Promise<SyncRequestResult> {
  const connection = await db.stravaConnection.findUnique({ where: { userId }, select: { userId: true } });
  if (!connection) return { state: "disconnected" };

  const start = stravaImportStartInstant();
  if (now < start) return { state: "before-start" };

  const job = await db.$transaction(async (tx) => {
    const checkpoint = await tx.stravaSyncState.upsert({ where: { userId }, create: { userId }, update: {} });
    // Serialize requests for this owner without a database-specific advisory key.
    await tx.$queryRaw`SELECT "userId" FROM "StravaSyncState" WHERE "userId" = ${userId} FOR UPDATE`;
    const active = await tx.stravaSyncJob.findFirst({
      where: { userId, status: { in: [...activeStatuses] } },
      orderBy: { createdAt: "desc" },
    });
    if (active) {
      if (active.status === "RUNNING" && active.leaseUntil && active.leaseUntil > now) return active;
      if (active.retryAt && active.retryAt > now) return active;
      if (active.status === "RUNNING") {
        return tx.stravaSyncJob.update({ where: { id: active.id }, data: {
          status: "QUEUED", leaseUntil: null, retryAt: null, lastErrorCode: "WORKER_INTERRUPTED",
        } });
      }
      return active;
    }
    const overlappedCheckpoint = checkpoint.lastCompletedThrough
      ? new Date(checkpoint.lastCompletedThrough.getTime() - delayedUploadOverlapMilliseconds)
      : start;
    const scanAfter = overlappedCheckpoint < start ? start : overlappedCheckpoint;
    return tx.stravaSyncJob.create({ data: {
      userId, trigger, status: "QUEUED", scanAfter, scanUntil: now,
    } });
  });

  // An unexpired worker owns the active job. Do not create overlapping work.
  if (job.status === "RUNNING" && job.leaseUntil && job.leaseUntil > now) {
    return { state: "running", jobId: job.id };
  }
  if (job.retryAt && job.retryAt > now) return { state: "queued", jobId: job.id };
  if (job.queuePublishedAt && !job.lastErrorCode) return { state: "queued", jobId: job.id };

  try {
    await enqueue(db, job.id, publish);
    return { state: "queued", jobId: job.id };
  } catch {
    // Keep the durable job; a later login or explicit retry can dispatch it.
    return { state: "queued", jobId: job.id, dispatchError: true };
  }
}

export async function enqueue(db: PrismaClient, jobId: string, publish: SyncPublisher = publishStravaSyncJob, delaySeconds = 0): Promise<void> {
  const job = await db.stravaSyncJob.update({
    where: { id: jobId },
    data: { enqueueSequence: { increment: 1 } },
    select: { id: true, enqueueSequence: true },
  });
  try {
    await publish(job.id, job.enqueueSequence, delaySeconds);
    await db.stravaSyncJob.update({ where: { id: job.id }, data: { queuePublishedAt: new Date() } });
  } catch (error) {
    await db.stravaSyncJob.update({ where: { id: jobId }, data: { lastErrorCode: "QUEUE_DELIVERY_FAILED" } });
    throw error;
  }
}

export function publicSyncSummary(job: StravaSyncJob) {
  return {
    id: job.id,
    status: job.status,
    trigger: job.trigger,
    attemptCount: job.attemptCount,
    importedCount: job.importedCount,
    alreadyImportedCount: job.alreadyImportedCount,
    tombstonedCount: job.tombstonedCount,
    beforeStartCount: job.beforeStartCount,
    unsupportedCount: job.unsupportedCount,
    possibleDuplicateCount: job.possibleDuplicateCount,
    possibleDuplicateIds: job.possibleDuplicateIds.slice(0, 20),
    failedCount: job.failedCount,
    lastErrorCode: job.lastErrorCode,
    queuePublishedAt: job.queuePublishedAt?.toISOString() ?? null,
    retryAt: job.retryAt?.toISOString() ?? null,
    updatedAt: job.updatedAt.toISOString(),
  };
}

export const syncLeaseMilliseconds = leaseMilliseconds;
