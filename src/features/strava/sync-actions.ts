"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { requireOwner } from "@/lib/auth-owner";
import { enqueue, publicSyncSummary, requestStravaSync } from "./sync-jobs";

export async function getStravaSyncStatusAction() {
  const owner = await requireOwner();
  const job = await prisma.stravaSyncJob.findFirst({ where: { userId: owner.id }, orderBy: { createdAt: "desc" } });
  return job ? publicSyncSummary(job) : null;
}

/** Owner-invoked catch-up and queue-dispatch retry; never accepts a user ID. */
export async function requestStravaSyncAction() {
  const owner = await requireOwner();
  const outcome = await requestStravaSync(prisma, owner.id, "MANUAL");
  revalidatePath("/integrations/strava");
  return outcome;
}

export async function retryStravaSyncAction(jobId: unknown) {
  if (typeof jobId !== "string" || !/^[a-zA-Z0-9_-]{1,64}$/.test(jobId)) return { ok: false as const };
  const owner = await requireOwner();
  const job = await prisma.stravaSyncJob.findFirst({ where: { id: jobId, userId: owner.id, status: { in: ["QUEUED", "RUNNING"] } } });
  if (!job) return { ok: false as const };
  if (job.retryAt && job.retryAt > new Date()) return { ok: true as const, retryAt: job.retryAt.toISOString() };
  try {
    await enqueue(prisma, job.id);
    revalidatePath("/integrations/strava");
    return { ok: true as const, retryAt: null };
  } catch {
    return { ok: false as const };
  }
}
