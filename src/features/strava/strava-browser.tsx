"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { disconnectStravaAction, importSelectedStravaActivitiesAction, loadStravaActivitiesAction, syncNewStravaActivitiesAction } from "./actions";
import type { StravaActivityView } from "./format";
import { useLocale } from "next-intl";
import { copyText, formatDate } from "@/i18n/shared";
import { useCopy } from "@/i18n/copy";
import type { Locale } from "@/i18n/shared";

type Feedback = { error?: string; cooldownUntil?: string | null };
type ImportResult = { imported: string[]; alreadyImported: string[]; restored: string[]; deleted: string[]; unsupported: { id: string; reason: string }[]; possibleDuplicates: { id: string; existingActivityId: string }[]; failed: { id: string; message: string }[]; cooldownUntil?: string | null };
const stravaSportLabels: Record<string, string> = {
  Run: "Running", TrailRun: "Trail running", VirtualRun: "Virtual running", Treadmill: "Treadmill running",
  Ride: "Cycling", MountainBikeRide: "Mountain biking", GravelRide: "Gravel cycling", VirtualRide: "Virtual cycling",
  Walk: "Walking", Hike: "Hiking", Swim: "Swimming", Workout: "Workout", WeightTraining: "Strength training",
  Yoga: "Yoga", Tennis: "Tennis", Pickleball: "Pickleball", Soccer: "Soccer", Rowing: "Rowing",
};

function cooldownLabel(value: string | null | undefined, locale: Locale) {
  if (!value) return null;
  const remaining = Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 60_000));
  return remaining ? copyText(locale, remaining === 1 ? "Try again in about {count} minute." : "Try again in about {count} minutes.", { count: new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB").format(remaining) }) : null;
}

export function StravaBrowser({ connected }: { connected: boolean }) {
  const locale = useLocale() as Locale; const t = useCopy();
  const router = useRouter();
  const [activities, setActivities] = useState<StravaActivityView[]>([]); const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]); const [confirmedDuplicates, setConfirmedDuplicates] = useState<string[]>([]);
  const [possibleDuplicateIds, setPossibleDuplicateIds] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<Feedback>({}); const [notice, setNotice] = useState(""); const [result, setResult] = useState<ImportResult | null>(null);
  const [syncPage, setSyncPage] = useState(0); const [busy, startTransition] = useTransition();

  function refresh(nextPage: number) {
    setFeedback({}); setNotice(""); setResult(null); setConfirmedDuplicates([]);
    startTransition(async () => {
      const response = await loadStravaActivitiesAction(nextPage);
      if (!response.ok) { setFeedback({ error: copyText(locale, response.error), cooldownUntil: response.cooldownUntil }); return; }
      setActivities(response.activities); setPage(nextPage); setSelected([]); setPossibleDuplicateIds([]); setNotice(copyText(locale, "{count} Strava activities loaded.", { count: response.activities.length }));
      if (response.rateLimit.cooldownUntil) setFeedback({ cooldownUntil: response.rateLimit.cooldownUntil });
    });
  }

  function applyOutcome(outcome: ImportResult) {
    setResult(outcome);
    if (outcome.cooldownUntil) setFeedback({ cooldownUntil: outcome.cooldownUntil });
    setPossibleDuplicateIds(outcome.possibleDuplicates.map((item) => item.id));
    const stateMap = new Map<string, StravaActivityView["importStatus"]>();
    outcome.imported.forEach((id) => stateMap.set(id, "IMPORTED")); outcome.alreadyImported.forEach((id) => stateMap.set(id, "IMPORTED"));
    outcome.restored.forEach((id) => stateMap.set(id, "IMPORTED")); outcome.deleted.forEach((id) => stateMap.set(id, "DELETED"));
    setActivities((items) => items.map((item) => stateMap.has(item.id) ? { ...item, importStatus: stateMap.get(item.id)! } : item));
    const resolved = new Set([...outcome.imported, ...outcome.alreadyImported, ...outcome.restored]);
    setSelected((ids) => ids.filter((id) => !resolved.has(id)));
    setNotice(copyText(locale, "Imported {count}; already imported {already}; restored {restored}; unsupported {unsupported}; needs duplicate confirmation {duplicates}; failed {failed}.", { count: outcome.imported.length, already: outcome.alreadyImported.length, restored: outcome.restored.length, unsupported: outcome.unsupported.length, duplicates: outcome.possibleDuplicates.length, failed: outcome.failed.length }));
    router.refresh();
  }

  function importIds(ids: string[], restoring: string[] = []) {
    if (!ids.length) return;
    const labels = ids.map((id) => activities.find((item) => item.id === id)?.name ?? id).join(", ");
    const hasDuplicate = ids.some((id) => possibleDuplicateIds.includes(id) && confirmedDuplicates.includes(id));
    const prompt = restoring.length ? copyText(locale, "Restore deleted Strava journal item(s): {names}?", { names: labels }) : copyText(locale, hasDuplicate ? "Re-fetch and import selected Strava activities, including a possible manual duplicate: {names}?" : "Re-fetch and import selected Strava activities into the journal: {names}?", { names: labels });
    if (!window.confirm(prompt)) return;
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const response = await importSelectedStravaActivitiesAction(ids, confirmedDuplicates, restoring);
      if (!response.ok) { setFeedback({ error: copyText(locale, response.error), cooldownUntil: response.cooldownUntil }); return; }
      applyOutcome(response.result);
    });
  }

  function sync(nextPage: number) {
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const response = await syncNewStravaActivitiesAction(nextPage);
      if (!response.ok) { setFeedback({ error: copyText(locale, response.error) }); return; }
      setSyncPage(response.result.hasMore ? nextPage : 0); applyOutcome(response.result);
    });
  }

  function disconnect() {
    if (!window.confirm(t("Disconnect Strava and remove its locally stored credentials? Imported journal activities will remain."))) return;
    startTransition(async () => {
      const response = await disconnectStravaAction();
      if (!response.ok) { setFeedback({ error: copyText(locale, response.error) }); return; }
      window.location.reload();
    });
  }

  const selectedActivities = activities.filter((activity) => selected.includes(activity.id) && activity.importStatus === "NEW" && activity.supportedType);
  return <section className="space-y-5">
    {connected && <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => refresh(1)} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? t("Working…") : t("Refresh activities")}</button>
      {activities.length > 0 && <button type="button" onClick={() => refresh(page + 1)} disabled={busy || activities.length < 20 || page >= 100} className="rounded-md border px-4 py-2 disabled:opacity-50">{t("Next discovery page")}</button>}
      <button type="button" onClick={() => sync(1)} disabled={busy} className="rounded-md border px-4 py-2 disabled:opacity-50">{t("Sync new activities · last 30 days")}</button>
      {syncPage > 0 && <button type="button" onClick={() => sync(syncPage + 1)} disabled={busy || syncPage >= 3} className="rounded-md border px-4 py-2 disabled:opacity-50">{t("Sync next 30-day page")}</button>}
      <button type="button" onClick={disconnect} disabled={busy} className="rounded-md border border-destructive px-4 py-2 text-destructive disabled:opacity-50">{t("Disconnect Strava")}</button>
    </div>}
    {selectedActivities.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3"><p className="text-sm">{t("Preview: {count} supported activities selected. Values will be fetched again from Strava.", { count: selectedActivities.length })}</p><button type="button" onClick={() => importIds(selectedActivities.map((item) => item.id))} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{t("Import selected")}</button></div>}
    {feedback.error && <p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{feedback.error} {cooldownLabel(feedback.cooldownUntil, locale)}</p>}
    {feedback.cooldownUntil && !feedback.error && <p role="status" className="text-sm text-muted-foreground">{t("Rate-limit feedback:")} {cooldownLabel(feedback.cooldownUntil, locale) ?? t("refresh available")}</p>}
    {notice && <p role="status" className="rounded-md border p-3 text-sm">{notice}</p>}
    {result && <div className="rounded-lg border p-3 text-sm"><p className="font-medium">{t("Import report")}</p>{result.failed.map((item) => <p key={item.id} role="alert">{item.id}: {copyText(locale, item.message)}</p>)}{result.unsupported.map((item) => <p key={item.id}>{item.id}: {t("Skipped · ")}{copyText(locale, item.reason)}</p>)}{result.possibleDuplicates.map((item) => <label key={item.id} className="mt-2 flex items-center gap-2"><input type="checkbox" checked={confirmedDuplicates.includes(item.id)} onChange={(event) => setConfirmedDuplicates((ids) => event.target.checked ? [...new Set([...ids, item.id])] : ids.filter((id) => id !== item.id))} />{t("Possible manual duplicate {id}; import anyway after confirming", { id: item.id })}</label>)}{result.possibleDuplicates.length > 0 && confirmedDuplicates.length > 0 && <button type="button" className="mt-3 rounded-md border px-3 py-2" disabled={busy} onClick={() => importIds(confirmedDuplicates.filter((id) => possibleDuplicateIds.includes(id)))}>{t("Import confirmed duplicate(s)")}</button>}</div>}
    {connected && activities.length === 0 && <p className="rounded-lg border p-5 text-sm text-muted-foreground">{t("Refresh or sync to browse Strava activities. Imports are explicit; no automatic sync runs.")}</p>}
    {activities.length > 0 && <ul aria-label={t("Activities from Strava")} className="grid gap-3 sm:grid-cols-2">{activities.map((activity) => {
      const status = possibleDuplicateIds.includes(activity.id) ? "Possible duplicate" : activity.importStatus === "NEW" ? "New" : activity.importStatus === "IMPORTED" ? "Imported" : activity.importStatus === "DELETED" ? "Previously deleted" : "Unsupported";
      return <li key={activity.id} className="rounded-lg border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{activity.name}</h2><p className="mt-1 text-sm text-muted-foreground">{activity.supportedType ? t(activity.supportedType) : stravaSportLabels[activity.type] ? t(stravaSportLabels[activity.type] as never) : activity.type} · {activity.berlinDate ? formatDate(activity.berlinDate, locale) : t("Date unavailable")}{activity.berlinTime ? ` ${t(" at ")}${activity.berlinTime} ${t("Berlin time")}` : ""}</p></div><span className="rounded-full bg-muted px-2 py-1 text-xs">Strava · {t(status)}</span></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-muted-foreground">{t("Distance")}</dt><dd>{activity.distanceKm == null ? t("Not provided") : `${activity.distanceKm} km`}</dd></div><div><dt className="text-muted-foreground">{t("Moving time")}</dt><dd>{activity.movingTime ?? t("Not provided")}</dd></div><div><dt className="text-muted-foreground">{t("Elapsed time")}</dt><dd>{activity.elapsedTime ?? t("Not provided")}</dd></div><div><dt className="text-muted-foreground">{t("Run pace")}</dt><dd>{activity.pace ? `${activity.pace} /km` : "—"}</dd></div><div><dt className="text-muted-foreground">{t("Elevation gain")}</dt><dd>{activity.elevationM == null ? t("Not provided") : `${activity.elevationM} m`}</dd></div><div><dt className="text-muted-foreground">{t("Strava activity ID")}</dt><dd className="break-all">{activity.id}</dd></div></dl>
        {activity.importStatus === "NEW" && activity.supportedType && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(activity.id)} onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, activity.id] : ids.filter((id) => id !== activity.id))} />{t("Select for import")}</label>}
        {activity.importStatus === "UNSUPPORTED" && <p className="mt-3 text-sm text-muted-foreground">{t("No safe FitJournal type mapping; this activity stays manual-only.")}</p>}
        {activity.importStatus === "DELETED" && <button type="button" disabled={busy} onClick={() => importIds([activity.id], [activity.id])} className="mt-3 rounded-md border px-3 py-2 text-sm">{t("Restore deleted import")}</button>}
        {activity.importStatus === "NEW" && activity.supportedType && <button type="button" disabled={busy} onClick={() => importIds([activity.id])} className="mt-3 rounded-md border px-3 py-2 text-sm">{t("Import activity")}</button>}
      </li>;
    })}</ul>}
  </section>;
}
