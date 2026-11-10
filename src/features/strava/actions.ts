"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { assertLocalRequestHost } from "./config";
import { pageSchema } from "./schema";
import { StravaApiError } from "./http";
import { strava } from "./server";

async function assertLocalSameOrigin() {
  const requestHeaders = await headers();
  assertLocalRequestHost(requestHeaders.get("host"));
  if (requestHeaders.get("origin") !== "http://localhost:3000") throw new Error("Local same-origin request required.");
}

export async function loadStravaActivitiesAction(pageInput: number) {
  try {
    await assertLocalSameOrigin();
    const page = pageSchema.parse(pageInput);
    const result = await strava.activities(page);
    return { ok: true as const, ...result };
  } catch (error) {
    if (error instanceof StravaApiError) return { ok: false as const, error: error.message, status: error.status, cooldownUntil: error.rateLimit.cooldownUntil };
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not load Strava activities." };
  }
}

export async function disconnectStravaAction() {
  try {
    await assertLocalSameOrigin();
    const result = await strava.disconnect();
    revalidatePath("/integrations/strava");
    return { ok: true as const, ...result };
  } catch {
    return { ok: false as const, error: "Could not disconnect Strava locally." };
  }
}
