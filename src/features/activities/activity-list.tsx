"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { timeInTimeZone } from "@/lib/dates/calendar-date";
import type { ActivityView } from "@/features/journal/service";
import { deleteActivityAction } from "./actions";
import { ActivityForm } from "./activity-form";
import { activityLabels } from "./labels";
import { formatDurationSeconds, runningPaceSeconds } from "./pace";
import { useCopy } from "@/i18n/copy";

export function ActivityList({ date, timeZone, activities }: { date: string; timeZone: string; activities: ActivityView[] }) {
  const t = useCopy();
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  function remove(id: string) {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await deleteActivityAction(id, date);
        if (!result.ok) { setError(result.error.message); return; }
        setNotice(t("Activity removed from this journal day.")); router.refresh();
      } catch { setError(t("Could not delete the activity. Try again.")); }
    });
  }
  const done = (saved?: boolean) => { setEditing(null); if (saved) setNotice(t("Activity saved.")); };
  return <section className="space-y-4" aria-labelledby="activities-heading">
    <div className="flex items-center justify-between gap-4"><div><h2 id="activities-heading" className="text-2xl font-semibold">{t("Activities")}</h2><p className="text-sm text-muted-foreground">{t("Movement and training for this day")}</p></div><Button onClick={() => { setNotice(""); setEditing("new"); }}>{t("Add activity")}</Button></div>
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing === "new" && <ActivityForm date={date} timeZone={timeZone} onDone={done} />}
    {activities.length === 0 ? <Card><CardContent className="py-10 text-center"><p className="font-medium">{t("No activities recorded yet")}</p><p className="mt-1 text-sm text-muted-foreground">{t("Add a run, tennis session, gym workout, or bodyweight workout.")}</p></CardContent></Card> :
      <div className="grid gap-4 lg:grid-cols-2">{activities.map((activity) => {
        const seconds = activity.durationSeconds ?? (activity.durationMinutes == null ? null : activity.durationMinutes * 60);
        const exactDuration = formatDurationSeconds(seconds);
        const pace = activity.type === "RUN" ? runningPaceSeconds(seconds, activity.distanceKm) : null;
        return <div key={activity.id}>{editing === activity.id ? <ActivityForm date={date} timeZone={timeZone} activity={activity} onDone={done} /> :
          <Card><CardHeader className="flex flex-row items-start justify-between gap-3"><div><CardTitle>{t(activityLabels[activity.type] as never)}</CardTitle>{activity.startedAt && <p className="mt-1 text-sm text-muted-foreground">{t("Started ")}{timeInTimeZone(activity.startedAt, timeZone)}</p>}{activity.source === "STRAVA" && <p className="mt-1 text-sm font-medium text-orange-700 dark:text-orange-300">Strava · {activity.sourceName}</p>}</div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setNotice(""); setEditing(activity.id); }}>{t("Edit")}</Button><AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete {name} activity?", { name: activityLabels[activity.type] })}</AlertDialogTitle><AlertDialogDescription>{activity.source === "STRAVA" ? t("This hides the imported activity from the journal but keeps a deduplication marker. Sync will not restore it silently.") : t("This manual activity will be permanently removed.")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={() => remove(activity.id)}>{t("Delete activity")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></CardHeader>
            <CardContent className="space-y-2 text-sm"><p>{exactDuration ? `${activity.source === "STRAVA" ? t("Moving time") : t("Duration")} ${exactDuration}` : t("Duration not recorded")}{activity.elapsedDurationSeconds != null ? ` · ${t("Elapsed time")} ${formatDurationSeconds(activity.elapsedDurationSeconds)}` : ""}{activity.distanceKm ? ` · ${activity.distanceKm} km` : ""}{pace ? ` · ${pace} min/km` : ""}</p>{activity.elevationGainM && <p>{t("Elevation gain: ")}{activity.elevationGainM} m</p>}<p>{activity.caloriesBurned === null ? t("Energy not recorded") : `${activity.caloriesBurned} kcal burned${activity.energyIsEstimate ? ` · ${t("estimate")}` : ""}`}</p>{activity.notes && <p className="text-muted-foreground">{activity.notes}</p>}</CardContent>
          </Card>}</div>;
      })}</div>}
  </section>;
}
