"use client";

import { useState, useTransition } from "react";
import { disconnectStravaAction, loadStravaActivitiesAction } from "./actions";
import type { StravaActivityView } from "./format";

type Feedback = { error?: string; cooldownUntil?: string | null };

function cooldownLabel(value?: string | null) {
  if (!value) return null;
  const remaining = Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 60_000));
  if (!remaining) return null;
  return `Try again in about ${remaining} minute${remaining === 1 ? "" : "s"}.`;
}

export function StravaBrowser({ connected }: { connected: boolean }) {
  const [activities, setActivities] = useState<StravaActivityView[]>([]);
  const [page, setPage] = useState(0);
  const [feedback, setFeedback] = useState<Feedback>({});
  const [notice, setNotice] = useState("");
  const [busy, startTransition] = useTransition();

  function refresh(nextPage: number) {
    setFeedback({}); setNotice("");
    startTransition(async () => {
      const result = await loadStravaActivitiesAction(nextPage);
      if (!result.ok) { setFeedback({ error: result.error, cooldownUntil: result.cooldownUntil }); return; }
      setActivities(result.activities); setPage(nextPage); setNotice(`${result.activities.length} Strava activities loaded for this page.`);
      if (result.rateLimit.cooldownUntil) setFeedback({ cooldownUntil: result.rateLimit.cooldownUntil });
    });
  }

  function disconnect() {
    if (!window.confirm("Disconnect Strava and remove its locally stored credentials? This does not change any journal entries.")) return;
    startTransition(async () => {
      const result = await disconnectStravaAction();
      if (!result.ok) { setFeedback({ error: result.error }); return; }
      setActivities([]); setNotice(result.remoteRevoked ? "Strava disconnected and remote access revoked." : "Local Strava credentials removed. Remote revocation could not be confirmed.");
      window.location.reload();
    });
  }

  return <section className="space-y-5">
    {connected && <div className="flex flex-wrap gap-3">
      <button type="button" onClick={() => refresh(1)} disabled={busy} className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Loading…" : "Refresh activities"}</button>
      {activities.length > 0 && <button type="button" onClick={() => refresh(page + 1)} disabled={busy || activities.length < 20} className="rounded-md border px-4 py-2 disabled:opacity-50">Next page</button>}
      <button type="button" onClick={disconnect} disabled={busy} className="rounded-md border border-destructive px-4 py-2 text-destructive disabled:opacity-50">Disconnect Strava</button>
    </div>}
    {feedback.error && <p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{feedback.error} {cooldownLabel(feedback.cooldownUntil)}</p>}
    {feedback.cooldownUntil && !feedback.error && <p role="status" className="text-sm text-muted-foreground">Strava rate-limit feedback: {cooldownLabel(feedback.cooldownUntil) ?? "refresh available"}</p>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {connected && activities.length === 0 && <p className="rounded-lg border p-5 text-sm text-muted-foreground">Select Refresh activities to browse recent activities. Viewing them never imports data into your journal.</p>}
    {activities.length > 0 && <ul aria-label="Activities from Strava" className="grid gap-3 sm:grid-cols-2">
      {activities.map((activity) => <li key={activity.id} className="rounded-lg border bg-card p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{activity.name}</h2><span className="shrink-0 rounded-full bg-muted px-2 py-1 text-xs">Strava</span></div>
        <p className="mt-1 text-sm text-muted-foreground">{activity.type} · {activity.berlinDate ?? "Date unavailable"}{activity.berlinTime ? ` at ${activity.berlinTime} Berlin time` : ""}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-muted-foreground">Distance</dt><dd>{activity.distanceKm == null ? "Not provided" : `${activity.distanceKm} km`}</dd></div>
          <div><dt className="text-muted-foreground">Moving time</dt><dd>{activity.movingTime ?? "Not provided"}</dd></div>
          <div><dt className="text-muted-foreground">Elapsed time</dt><dd>{activity.elapsedTime ?? "Not provided"}</dd></div>
          <div><dt className="text-muted-foreground">Run pace</dt><dd>{activity.pace ? `${activity.pace} /km` : "—"}</dd></div>
          <div><dt className="text-muted-foreground">Elevation gain</dt><dd>{activity.elevationM == null ? "Not provided" : `${activity.elevationM} m`}</dd></div>
          <div><dt className="text-muted-foreground">Strava activity ID</dt><dd className="break-all">{activity.id}</dd></div>
        </dl>
      </li>)}
    </ul>}
  </section>;
}
