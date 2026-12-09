"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { disconnectStravaAction, importSelectedStravaActivitiesAction, loadStravaActivitiesAction, loadStravaDuplicateCandidatesAction, syncNewStravaActivitiesAction } from "./actions";
import { requestStravaSyncAction } from "./sync-actions";
import type { StravaActivityView } from "./format";
import { useLocale } from "next-intl";
import { copyText, formatDate } from "@/i18n/shared";
import { useCopy } from "@/i18n/copy";
import type { Locale } from "@/i18n/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, RefreshCw, Unplug, Upload } from "lucide-react";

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
  return remaining ? copyText(locale, remaining === 1 ? "Try again in about {count} minute." : "Try again in about {count} minutes.", { count: new Intl.NumberFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB").format(remaining) }) : null;
}

function localizedStravaMessage(message: string, locale: Locale) {
  const unsupported = /^Unsupported Strava sport: (.+)$/.exec(message);
  return unsupported ? copyText(locale, "Unsupported Strava sport: {type}", { type: unsupported[1] }) : copyText(locale, message);
}

export function StravaBrowser({ connected, startDate, reviewDuplicateIds }: { connected: boolean; startDate: string; reviewDuplicateIds: string[] }) {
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

  function catchUp() {
    const startLabel = formatDate(startDate, locale);
    if (!window.confirm(copyText(locale, "This explicit action scans supported activities from {date} onward. Existing imports and deleted items are protected; possible manual duplicates are skipped for review.", { date: startLabel }))) return;
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const outcome = await requestStravaSyncAction();
      if (outcome.state === "disconnected") { setFeedback({ error: t("Connect Strava before importing activities.") }); return; }
      if (outcome.state === "before-start") { setNotice(copyText(locale, "Tracking starts on {date} (Europe/Berlin).", { date: startLabel })); return; }
      setNotice("dispatchError" in outcome && outcome.dispatchError ? t("Strava sync could not be queued. Your login still succeeded; retry from Strava.") : t("Strava sync queued"));
      router.refresh();
    });
  }

  function reviewDuplicates() {
    if (!reviewDuplicateIds.length || busy) return;
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const response = await loadStravaDuplicateCandidatesAction(reviewDuplicateIds.slice(0, 20));
      if (!response.ok) { setFeedback({ error: copyText(locale, response.error, { count: reviewDuplicateIds.length }) }); return; }
      setActivities(response.activities); setSelected([]); setPage(0);
      setPossibleDuplicateIds(response.activities.map((activity) => activity.id));
      if (response.cooldownUntil) setFeedback({ cooldownUntil: response.cooldownUntil });
      setNotice(copyText(locale, "Loaded {count} possible duplicate activities for review.", { count: response.activities.length }));
      if (response.failed.length) setFeedback({ error: copyText(locale, "Could not load {count} possible duplicate activities.", { count: response.failed.length }), cooldownUntil: response.cooldownUntil });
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

  const selectableActivities = activities.filter((activity) => activity.importStatus === "NEW" && activity.supportedType);
  const selectedActivities = activities.filter((activity) => selected.includes(activity.id) && activity.importStatus === "NEW" && activity.supportedType);
  const allSelectableSelected = selectableActivities.length > 0 && selectableActivities.every((activity) => selected.includes(activity.id));
  return <section className="space-y-5">
    {connected && <Card className="rounded-2xl shadow-sm"><CardContent className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><RefreshCw aria-hidden="true" className="size-4" /></span><div><h2 className="font-semibold">{t("Activity discovery and sync")}</h2><p className="text-sm text-muted-foreground">{t("Refresh one page or manually sync recent activities. Nothing is imported until you choose an import action.")}</p></div></div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11" onClick={() => refresh(1)} disabled={busy}>{busy ? t("Working…") : <><RefreshCw aria-hidden="true" />{t("Refresh activities")}</>}</Button>
        {activities.length > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={() => refresh(page + 1)} disabled={busy || activities.length < 20 || page >= 100}>{t("Next discovery page")}</Button>}
        <Button type="button" variant="outline" className="min-h-11" onClick={() => sync(1)} disabled={busy}>{t("Sync new activities · last 30 days")}</Button>
        <Button type="button" variant="outline" className="min-h-11" onClick={catchUp} disabled={busy}><RefreshCw aria-hidden="true" />{t("Run catch-up sync")}</Button>
        {reviewDuplicateIds.length > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={reviewDuplicates} disabled={busy}>{t("Review {count} possible duplicates from automatic sync", { count: reviewDuplicateIds.length })}</Button>}
        {syncPage > 0 && <Button type="button" variant="outline" className="min-h-11" onClick={() => sync(syncPage + 1)} disabled={busy || syncPage >= 3}>{t("Sync next 30-day page")}</Button>}
        <Button type="button" variant="outline" className="min-h-11 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={disconnect} disabled={busy}>{busy ? t("Working…") : <><Unplug aria-hidden="true" />{t("Disconnect Strava")}</>}</Button>
      </div>
    </CardContent></Card>}
    {selectableActivities.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-muted/40 p-3 sm:p-4"><label className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium"><input type="checkbox" className="size-4 accent-primary" checked={allSelectableSelected} onChange={(event) => setSelected(event.target.checked ? selectableActivities.map((activity) => activity.id) : [])} />{t("Select all new supported activities")}</label><span className="text-sm text-muted-foreground">{t("{count} selected", { count: selectedActivities.length })}</span></div>}
    {selectedActivities.length > 0 && <Card className="rounded-2xl border-primary/30 bg-secondary/20 shadow-sm"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-sm">{t("Preview: {count} supported activities selected. Values will be fetched again from Strava.", { count: selectedActivities.length })}</p><Button type="button" className="min-h-11 w-full sm:w-auto" onClick={() => importIds(selectedActivities.map((item) => item.id))} disabled={busy}><Upload aria-hidden="true" />{t("Import selected")}</Button></CardContent></Card>}
    {feedback.error && <p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{feedback.error} {cooldownLabel(feedback.cooldownUntil, locale)}</p>}
    {feedback.cooldownUntil && !feedback.error && <p role="status" className="text-sm text-muted-foreground">{t("Rate-limit feedback:")} {cooldownLabel(feedback.cooldownUntil, locale) ?? t("refresh available")}</p>}
    {notice && <p role="status" className="rounded-md border p-3 text-sm">{notice}</p>}
    {result && <Card className="rounded-2xl border-primary/20"><CardContent className="space-y-2 p-4 text-sm"><p className="font-semibold">{t("Import report")}</p>{result.failed.map((item) => <p key={item.id} role="alert" className="break-words rounded-lg bg-destructive/10 p-2 text-destructive">{item.id}: {localizedStravaMessage(item.message, locale)}</p>)}{result.unsupported.map((item) => <p key={item.id} className="break-words rounded-lg bg-muted p-2">{item.id}: {t("Skipped · ")}{localizedStravaMessage(item.reason, locale)}</p>)}{result.possibleDuplicates.map((item) => <label key={item.id} className="mt-2 flex min-h-11 items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-50 p-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={confirmedDuplicates.includes(item.id)} onChange={(event) => setConfirmedDuplicates((ids) => event.target.checked ? [...new Set([...ids, item.id])] : ids.filter((id) => id !== item.id))} />{t("Possible manual duplicate {id}; import anyway after confirming", { id: item.id })}</label>)}{result.possibleDuplicates.length > 0 && confirmedDuplicates.length > 0 && <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={busy} onClick={() => importIds(confirmedDuplicates.filter((id) => possibleDuplicateIds.includes(id)))}><Upload aria-hidden="true" />{t("Import confirmed duplicate(s)")}</Button>}</CardContent></Card>}
    {connected && activities.length === 0 && <Card className="rounded-2xl border-dashed"><CardContent className="flex flex-col items-center p-6 text-center"><span className="mb-3 grid size-10 place-items-center rounded-xl bg-secondary text-secondary-foreground"><Activity aria-hidden="true" className="size-5" /></span><p className="font-medium text-foreground">{t("No Strava activities loaded")}</p><p className="mt-1 max-w-lg text-sm text-muted-foreground">{t("Refresh or sync to browse Strava activities. Imports are explicit; no automatic sync runs.")}</p></CardContent></Card>}
    {activities.length > 0 && <ul aria-label={t("Activities from Strava")} className="grid min-w-0 gap-3 sm:grid-cols-2">{activities.map((activity) => {
      const status = possibleDuplicateIds.includes(activity.id) ? "Possible duplicate" : activity.importStatus === "NEW" ? "New" : activity.importStatus === "IMPORTED" ? "Imported" : activity.importStatus === "DELETED" ? "Previously deleted" : "Unsupported";
      const statusStyle = status === "Imported" ? "bg-secondary text-secondary-foreground" : status === "Possible duplicate" ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100" : status === "Unsupported" || status === "Previously deleted" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary";
      const activityMetrics = [
        { label: "Distance", value: activity.distanceKm == null ? t("Not provided") : `${new Intl.NumberFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 2 }).format(Number(activity.distanceKm))} km` },
        { label: "Moving time", value: activity.movingTime ?? t("Not provided") },
        { label: "Elapsed time", value: activity.elapsedTime ?? t("Not provided") },
        { label: "Run pace", value: activity.pace ? `${activity.pace} /km` : "—" },
        { label: "Elevation gain", value: activity.elevationM == null ? t("Not provided") : `${activity.elevationM} m` },
      ];
      return <li key={activity.id} className="min-w-0"><Card className="h-full min-w-0 rounded-2xl shadow-sm"><CardContent className="flex h-full flex-col p-4 sm:p-5">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="break-words text-base font-semibold">{activity.name}</h2><p className="mt-1 break-words text-sm text-muted-foreground">{activity.supportedType ? t(activity.supportedType) : stravaSportLabels[activity.type] ? t(stravaSportLabels[activity.type] as never) : activity.type} · {activity.berlinDate ? formatDate(activity.berlinDate, locale) : t("Date unavailable")}{activity.berlinTime ? ` ${t(" at ")}${activity.berlinTime} ${t("Berlin time")}` : ""}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle}`}>Strava · {t(status)}</span></div>
        <dl className="mt-4 grid grid-cols-2 gap-2 sm:gap-3">{activityMetrics.map(({ label, value }) => <div key={label} className="min-w-0 rounded-xl border bg-background/70 p-2.5"><dt className="text-xs text-muted-foreground">{t(label as never)}</dt><dd className="mt-1 break-words text-sm font-medium tabular-nums">{value}</dd></div>)}<div className="min-w-0 rounded-xl border bg-background/70 p-2.5"><dt className="text-xs text-muted-foreground">{t("Strava activity ID")}</dt><dd className="mt-1 break-all text-xs text-muted-foreground">{activity.id}</dd></div></dl>
        {activity.importStatus === "NEW" && activity.supportedType && <label className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-ring/30"><input type="checkbox" aria-label={t("Select {name} for import", { name: activity.name })} className="size-4 shrink-0 accent-primary" checked={selected.includes(activity.id)} onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, activity.id] : ids.filter((id) => id !== activity.id))} />{t("Select for import")}</label>}
        {activity.importStatus === "UNSUPPORTED" && <p className="mt-3 text-sm text-muted-foreground">{t("No safe FitJournal type mapping; this activity stays manual-only.")}</p>}
        {activity.importStatus === "DELETED" && <Button type="button" variant="outline" disabled={busy} onClick={() => importIds([activity.id], [activity.id])} className="mt-3 min-h-11 w-full">{t("Restore deleted import")}</Button>}
        {activity.importStatus === "NEW" && activity.supportedType && <Button type="button" variant="outline" disabled={busy} onClick={() => importIds([activity.id])} className="mt-3 min-h-11 w-full"><Upload aria-hidden="true" />{t("Import activity")}</Button>}
      </CardContent></Card></li>;
    })}</ul>}
  </section>;
}
