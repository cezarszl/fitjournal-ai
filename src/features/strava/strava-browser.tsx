"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { disconnectStravaAction, importSelectedStravaActivitiesAction, loadStravaActivitiesAction, syncNewStravaActivitiesAction } from "./actions";
import type { StravaActivityView } from "./format";

type Feedback = { error?: string; cooldownUntil?: string | null };
type ImportResult = { imported: string[]; alreadyImported: string[]; restored: string[]; deleted: string[]; unsupported: { id: string; reason: string }[]; possibleDuplicates: { id: string; existingActivityId: string }[]; failed: { id: string; message: string }[]; cooldownUntil?: string | null };

function cooldownLabel(value?: string | null) {
  if (!value) return null;
  const remaining = Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 60_000));
  return remaining ? `Try again in about ${remaining} minute${remaining === 1 ? "" : "s"}.` : null;
}

export function StravaBrowser({ connected }: { connected: boolean }) {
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
      if (!response.ok) { setFeedback({ error: response.error, cooldownUntil: response.cooldownUntil }); return; }
      setActivities(response.activities); setPage(nextPage); setSelected([]); setPossibleDuplicateIds([]); setNotice(`${response.activities.length} Strava activities loaded.`);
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
    setNotice(`Imported ${outcome.imported.length}; already imported ${outcome.alreadyImported.length}; restored ${outcome.restored.length}; unsupported ${outcome.unsupported.length}; needs duplicate confirmation ${outcome.possibleDuplicates.length}; failed ${outcome.failed.length}.`);
    router.refresh();
  }

  function importIds(ids: string[], restoring: string[] = []) {
    if (!ids.length) return;
    const labels = ids.map((id) => activities.find((item) => item.id === id)?.name ?? id).join(", ");
    const hasDuplicate = ids.some((id) => possibleDuplicateIds.includes(id) && confirmedDuplicates.includes(id));
    const prompt = restoring.length ? `Restore deleted Strava journal item(s): ${labels}?` : `Re-fetch and import selected Strava activities into the journal: ${labels}${hasDuplicate ? " (including a possible manual duplicate)" : ""}?`;
    if (!window.confirm(prompt)) return;
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const response = await importSelectedStravaActivitiesAction(ids, confirmedDuplicates, restoring);
      if (!response.ok) { setFeedback({ error: response.error, cooldownUntil: response.cooldownUntil }); return; }
      applyOutcome(response.result);
    });
  }

  function sync(nextPage: number) {
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const response = await syncNewStravaActivitiesAction(nextPage);
      if (!response.ok) { setFeedback({ error: response.error }); return; }
      setSyncPage(response.result.hasMore ? nextPage : 0); applyOutcome(response.result);
    });
  }

  function disconnect() {
    if (!window.confirm("Disconnect Strava and remove its locally stored credentials? Imported journal activities will remain.")) return;
    startTransition(async () => {
      const response = await disconnectStravaAction();
      if (!response.ok) { setFeedback({ error: response.error }); return; }
      window.location.reload();
    });
  }

  const selectedActivities = activities.filter((activity) => selected.includes(activity.id) && activity.importStatus === "NEW" && activity.supportedType);
  return <section className="space-y-5">
    {connected && <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => refresh(1)} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Working…" : "Refresh activities"}</button>
      {activities.length > 0 && <button type="button" onClick={() => refresh(page + 1)} disabled={busy || activities.length < 20 || page >= 100} className="rounded-md border px-4 py-2 disabled:opacity-50">Next discovery page</button>}
      <button type="button" onClick={() => sync(1)} disabled={busy} className="rounded-md border px-4 py-2 disabled:opacity-50">Sync new activities · last 30 days</button>
      {syncPage > 0 && <button type="button" onClick={() => sync(syncPage + 1)} disabled={busy || syncPage >= 3} className="rounded-md border px-4 py-2 disabled:opacity-50">Sync next 30-day page</button>}
      <button type="button" onClick={disconnect} disabled={busy} className="rounded-md border border-destructive px-4 py-2 text-destructive disabled:opacity-50">Disconnect Strava</button>
    </div>}
    {selectedActivities.length > 0 && <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/40 p-3"><p className="text-sm">Preview: {selectedActivities.length} supported activity/activity items selected. Values will be fetched again from Strava.</p><button type="button" onClick={() => importIds(selectedActivities.map((item) => item.id))} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Import selected</button></div>}
    {feedback.error && <p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{feedback.error} {cooldownLabel(feedback.cooldownUntil)}</p>}
    {feedback.cooldownUntil && !feedback.error && <p role="status" className="text-sm text-muted-foreground">Rate-limit feedback: {cooldownLabel(feedback.cooldownUntil) ?? "refresh available"}</p>}
    {notice && <p role="status" className="rounded-md border p-3 text-sm">{notice}</p>}
    {result && <div className="rounded-lg border p-3 text-sm"><p className="font-medium">Import report</p>{result.failed.map((item) => <p key={item.id} role="alert">{item.id}: {item.message}</p>)}{result.unsupported.map((item) => <p key={item.id}>{item.id}: skipped · {item.reason}</p>)}{result.possibleDuplicates.map((item) => <label key={item.id} className="mt-2 flex items-center gap-2"><input type="checkbox" checked={confirmedDuplicates.includes(item.id)} onChange={(event) => setConfirmedDuplicates((ids) => event.target.checked ? [...new Set([...ids, item.id])] : ids.filter((id) => id !== item.id))} />Possible manual duplicate {item.id}; import anyway after confirming</label>)}{result.possibleDuplicates.length > 0 && confirmedDuplicates.length > 0 && <button type="button" className="mt-3 rounded-md border px-3 py-2" disabled={busy} onClick={() => importIds(confirmedDuplicates.filter((id) => possibleDuplicateIds.includes(id)))}>Import confirmed duplicate(s)</button>}</div>}
    {connected && activities.length === 0 && <p className="rounded-lg border p-5 text-sm text-muted-foreground">Refresh or sync to browse Strava activities. Imports are explicit; no automatic sync runs.</p>}
    {activities.length > 0 && <ul aria-label="Activities from Strava" className="grid gap-3 sm:grid-cols-2">{activities.map((activity) => {
      const status = possibleDuplicateIds.includes(activity.id) ? "Possible duplicate" : activity.importStatus === "NEW" ? "New" : activity.importStatus === "IMPORTED" ? "Imported" : activity.importStatus === "DELETED" ? "Previously deleted" : "Unsupported";
      return <li key={activity.id} className="rounded-lg border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">{activity.name}</h2><p className="mt-1 text-sm text-muted-foreground">{activity.type} · {activity.berlinDate ?? "Date unavailable"}{activity.berlinTime ? ` at ${activity.berlinTime} Berlin time` : ""}</p></div><span className="rounded-full bg-muted px-2 py-1 text-xs">Strava · {status}</span></div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-muted-foreground">Distance</dt><dd>{activity.distanceKm == null ? "Not provided" : `${activity.distanceKm} km`}</dd></div><div><dt className="text-muted-foreground">Moving time</dt><dd>{activity.movingTime ?? "Not provided"}</dd></div><div><dt className="text-muted-foreground">Elapsed time</dt><dd>{activity.elapsedTime ?? "Not provided"}</dd></div><div><dt className="text-muted-foreground">Run pace</dt><dd>{activity.pace ? `${activity.pace} /km` : "—"}</dd></div><div><dt className="text-muted-foreground">Elevation gain</dt><dd>{activity.elevationM == null ? "Not provided" : `${activity.elevationM} m`}</dd></div><div><dt className="text-muted-foreground">Strava activity ID</dt><dd className="break-all">{activity.id}</dd></div></dl>
        {activity.importStatus === "NEW" && activity.supportedType && <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(activity.id)} onChange={(event) => setSelected((ids) => event.target.checked ? [...ids, activity.id] : ids.filter((id) => id !== activity.id))} />Select for import</label>}
        {activity.importStatus === "UNSUPPORTED" && <p className="mt-3 text-sm text-muted-foreground">No safe FitJournal type mapping; this activity stays manual-only.</p>}
        {activity.importStatus === "DELETED" && <button type="button" disabled={busy} onClick={() => importIds([activity.id], [activity.id])} className="mt-3 rounded-md border px-3 py-2 text-sm">Restore deleted import</button>}
        {activity.importStatus === "NEW" && activity.supportedType && <button type="button" disabled={busy} onClick={() => importIds([activity.id])} className="mt-3 rounded-md border px-3 py-2 text-sm">Import activity</button>}
      </li>;
    })}</ul>}
  </section>;
}
