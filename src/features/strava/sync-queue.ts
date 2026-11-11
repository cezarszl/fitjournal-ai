import "server-only";

import { QueueClient, type VercelRegion } from "@vercel/queue";

export const STRAVA_SYNC_TOPIC = "fitjournal-strava-sync";
const queueRegion = (process.env.STRAVA_SYNC_QUEUE_REGION ?? process.env.VERCEL_REGION ?? "fra1") as VercelRegion;
export const stravaQueue = new QueueClient({ region: queueRegion });

export async function publishStravaSyncJob(jobId: string, sequence: number, delaySeconds = 0): Promise<void> {
  await stravaQueue.send(STRAVA_SYNC_TOPIC, { jobId }, {
    idempotencyKey: `${jobId}:${sequence}`,
    delaySeconds,
    retentionSeconds: 7 * 24 * 60 * 60,
  });
}
