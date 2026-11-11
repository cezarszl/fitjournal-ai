import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db/prisma";
import { processStravaSyncMessage } from "@/features/strava/sync-worker";
import { stravaQueue } from "@/features/strava/sync-queue";

export const runtime = "nodejs";
export const maxDuration = 60;

const queueCallback = stravaQueue.handleCallback(async (message) => {
  await processStravaSyncMessage(prisma, message);
  revalidatePath("/integrations/strava");
  revalidatePath("/journal/[date]", "page");
  revalidatePath("/statistics");
});

export async function POST(request: Request): Promise<Response> {
  return queueCallback(request);
}
