"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { assertLocalRequestHost } from "./config";
import { pageSchema } from "./schema";
import { StravaApiError } from "./http";
import { strava } from "./server";
import { journal } from "@/features/journal/server";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { mapStravaActivity, mapStravaType } from "./import-mapping";
import { toActivityView } from "./format";
import { z } from "zod";
import { requireOwner } from "@/lib/auth-owner";

async function assertLocalSameOrigin() {
  await requireOwner();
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

export async function loadStravaDuplicateCandidatesAction(idsInput: unknown) {
  try {
    await assertLocalSameOrigin();
    const ids = z.array(z.string().regex(/^\d{1,16}$/)).min(1).max(20).parse(idsInput);
    const states = await journal.getStravaImportStates(ids);
    if (!states.ok) throw new Error(states.error.message);
    const timeZone = await localTimeZone();
    const activities = [] as ReturnType<typeof toActivityView>[];
    const failed: { id: string; message: string }[] = [];
    let cooldownUntil: string | null = null;
    for (const id of ids) {
      if (states.value[id]) continue;
      try {
        const detail = await strava.activityDetail(id);
        const view = toActivityView(detail, timeZone);
        const supportedType = mapStravaType(detail);
        activities.push({ ...view, supportedType, importStatus: supportedType ? "NEW" : "UNSUPPORTED", possibleDuplicate: true });
      } catch (error) {
        if (error instanceof StravaApiError && error.rateLimit.cooldownUntil) cooldownUntil = error.rateLimit.cooldownUntil;
        failed.push({ id, message: error instanceof Error ? error.message : "Could not load this Strava activity." });
        if (cooldownUntil) break;
      }
    }
    return { ok: true as const, activities, failed, cooldownUntil };
  } catch (error) {
    if (error instanceof StravaApiError) return { ok: false as const, error: error.message, cooldownUntil: error.rateLimit.cooldownUntil };
    return { ok: false as const, error: error instanceof Error ? error.message : "Could not load possible duplicates.", cooldownUntil: null };
  }
}

const idsSchema = z.array(z.string().regex(/^\d{1,16}$/)).min(1).max(20);
const optionalIdsSchema = z.array(z.string().regex(/^\d{1,16}$/)).max(20);
const syncPageSchema = z.number().int().min(1).max(3);

async function importActivities(idsInput: unknown, confirmedInput: unknown, restoreInput: unknown) {
  const ids = idsSchema.parse(idsInput);
  const confirmed = new Set(optionalIdsSchema.parse(Array.isArray(confirmedInput) ? confirmedInput : []));
  const restore = new Set(optionalIdsSchema.parse(Array.isArray(restoreInput) ? restoreInput : []));
  if ([...confirmed, ...restore].some((id) => !ids.includes(id))) throw new Error("Only selected activities may be confirmed.");
  const states = await journal.getStravaImportStates(ids);
  if (!states.ok) throw new Error(states.error.message);
  const timeZone = await localTimeZone();
  const outcome = { imported: [] as string[], alreadyImported: [] as string[], restored: [] as string[], deleted: [] as string[], unsupported: [] as { id: string; reason: string }[], possibleDuplicates: [] as { id: string; existingActivityId: string }[], failed: [] as { id: string; message: string }[], cooldownUntil: null as string | null };
  for (const id of ids) {
    if (outcome.cooldownUntil) { outcome.failed.push({ id, message: "Not attempted because Strava returned a rate limit." }); continue; }
    try {
      const state = states.value[id];
      if (state === "IMPORTED") { outcome.alreadyImported.push(id); continue; }
      const detail = await strava.activityDetail(id);
      const mapped = mapStravaActivity(detail, timeZone);
      if (!mapped.supported) { outcome.unsupported.push({ id, reason: mapped.reason }); continue; }
      if (state === "DELETED") {
        if (!restore.has(id)) { outcome.deleted.push(id); continue; }
        const restored = await journal.restoreDeletedStravaActivity({ externalActivityId: id });
        if (!restored.ok) throw new Error(restored.error.message);
        outcome.restored.push(id); continue;
      }
      const duplicate = await journal.findPossibleManualDuplicate({ ...mapped.value, confirmPossibleDuplicate: false });
      if (!duplicate.ok) throw new Error(duplicate.error.message);
      if (duplicate.value && !confirmed.has(id)) {
        outcome.possibleDuplicates.push({ id, existingActivityId: duplicate.value.id }); continue;
      }
      const imported = await journal.importStravaActivity({ ...mapped.value, confirmPossibleDuplicate: confirmed.has(id) });
      if (!imported.ok) {
        if (imported.error.code === "CONFLICT" && imported.error.message.includes("already imported")) outcome.alreadyImported.push(id);
        else throw new Error(imported.error.message);
      } else outcome.imported.push(id);
    } catch (error) {
      if (error instanceof StravaApiError && error.rateLimit.cooldownUntil) outcome.cooldownUntil = error.rateLimit.cooldownUntil;
      outcome.failed.push({ id, message: error instanceof Error ? error.message : "Import failed." });
    }
  }
  revalidatePath("/integrations/strava"); revalidatePath("/journal/[date]", "page"); revalidatePath("/statistics");
  return outcome;
}

export async function importSelectedStravaActivitiesAction(ids: unknown, confirmedIds: unknown = [], restoreIds: unknown = []) {
  try { await assertLocalSameOrigin(); return { ok: true as const, result: await importActivities(ids, confirmedIds, restoreIds) }; }
  catch (error) { return { ok: false as const, error: error instanceof Error ? error.message : "Import failed.", cooldownUntil: null }; }
}

export async function syncNewStravaActivitiesAction(pageInput: number) {
  try {
    await assertLocalSameOrigin();
    const page = syncPageSchema.parse(pageInput);
    const after = Math.floor((Date.now() - 30 * 24 * 60 * 60_000) / 1000);
    const listed = await strava.activities(page, after);
    const ids = listed.activities.filter((activity) => activity.importStatus === "NEW" && activity.supportedType).map((activity) => activity.id);
    const alreadyImported = listed.activities.filter((activity) => activity.importStatus === "IMPORTED").map((activity) => activity.id);
    const deleted = listed.activities.filter((activity) => activity.importStatus === "DELETED").map((activity) => activity.id);
    const unsupported = listed.activities.filter((activity) => !activity.supportedType).map((activity) => ({ id: activity.id, reason: `Unsupported Strava sport: ${activity.type}` }));
    if (ids.length === 0) return { ok: true as const, result: { imported: [], alreadyImported, restored: [], deleted, unsupported, possibleDuplicates: [], failed: [], cooldownUntil: listed.rateLimit.cooldownUntil, page, hasMore: listed.activities.length === 20 } };
    const result = await importActivities(ids, [], []);
    return { ok: true as const, result: { ...result, alreadyImported: [...alreadyImported, ...result.alreadyImported], deleted: [...deleted, ...result.deleted], unsupported, cooldownUntil: result.cooldownUntil ?? listed.rateLimit.cooldownUntil, page, hasMore: listed.activities.length === 20 } };
  } catch (error) {
    if (error instanceof StravaApiError) return { ok: false as const, error: error.message, cooldownUntil: error.rateLimit.cooldownUntil };
    return { ok: false as const, error: error instanceof Error ? error.message : "Sync failed." };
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
