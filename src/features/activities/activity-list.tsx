"use client";

import { useContext, useState, useTransition } from "react";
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
import { EmptyState } from "@/components/dashboard/empty-state";
import { SectionHeader } from "@/components/dashboard/page-header";
import { Activity as ActivityIcon } from "lucide-react";
import { LocaleContext } from "@/i18n/copy";
import { formatNumber } from "@/i18n/shared";
import { localizeMessage } from "@/i18n/shared";

export function ActivityList({ date, timeZone, activities }: { date: string; timeZone: string; activities: ActivityView[] }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const number = (value: string | number) => formatNumber(value, locale, { maximumFractionDigits: 2 });
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState(""); const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  function remove(id: string) {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await deleteActivityAction(id, date);
        if (!result.ok) { setError(localizeMessage(locale, result.error.message)); return; }
        setNotice(t("Activity removed from this journal day.")); router.refresh();
      } catch { setError(t("Could not delete the activity. Try again.")); }
    });
  }
  const done = (saved?: boolean) => { setEditing(null); if (saved) setNotice(t("Activity saved.")); };
  return <section className="min-w-0 space-y-4" aria-labelledby="activities-heading">
    <SectionHeader id="activities-heading" title={t("Activities")} description={t("Movement and training for this day")} action={<Button className="min-h-11 w-full sm:w-auto" onClick={() => { setNotice(""); setEditing("new"); }}>{t("Add activity")}</Button>} />
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing === "new" && <ActivityForm date={date} timeZone={timeZone} onDone={done} />}
    {activities.length === 0 ? <EmptyState icon={<ActivityIcon className="size-5" />} title={t("No activities recorded yet")} description={t("Add a run, tennis session, gym workout, or bodyweight workout.")} /> :
      <div className="grid min-w-0 gap-3">{activities.map((activity) => {
        const seconds = activity.durationSeconds ?? (activity.durationMinutes == null ? null : activity.durationMinutes * 60);
        const exactDuration = formatDurationSeconds(seconds);
        const pace = activity.type === "RUN" ? runningPaceSeconds(seconds, activity.distanceKm) : null;
        return <div key={activity.id}>{editing === activity.id ? <ActivityForm date={date} timeZone={timeZone} activity={activity} onDone={done} /> :
          <Card className="min-w-0 rounded-2xl shadow-sm"><CardHeader className="flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:p-5"><div className="min-w-0"><CardTitle className="break-words">{t(activityLabels[activity.type] as never)}</CardTitle>{activity.startedAt && <p className="mt-1 text-sm text-muted-foreground">{t("Started ")}{timeInTimeZone(activity.startedAt, timeZone)}</p>}{activity.source === "STRAVA" && <p className="mt-1 break-words text-sm font-medium text-orange-700 dark:text-orange-300">Strava · {activity.sourceName}</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto"><Button className="min-h-10 flex-1 sm:flex-none" size="sm" variant="outline" onClick={() => { setNotice(""); setEditing(activity.id); }}>{t("Edit")}</Button><AlertDialog><AlertDialogTrigger asChild><Button className="min-h-10 flex-1 sm:flex-none" size="sm" variant="destructive" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete {name} activity?", { name: activityLabels[activity.type] })}</AlertDialogTitle><AlertDialogDescription>{activity.source === "STRAVA" ? t("This hides the imported activity from the journal but keeps a deduplication marker. Sync will not restore it silently.") : t("This manual activity will be permanently removed.")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={() => remove(activity.id)}>{t("Delete activity")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></CardHeader>
            <CardContent className="space-y-2 break-words p-4 pt-0 text-sm sm:p-5 sm:pt-0"><p>{exactDuration ? `${activity.source === "STRAVA" ? t("Moving time") : t("Duration")} ${exactDuration}` : t("Duration not recorded")}{activity.elapsedDurationSeconds != null ? ` · ${t("Elapsed time")} ${formatDurationSeconds(activity.elapsedDurationSeconds)}` : ""}{activity.distanceKm ? ` · ${number(activity.distanceKm)} km` : ""}{pace ? ` · ${pace} min/km` : ""}</p>{activity.elevationGainM && <p>{t("Elevation gain: ")}{number(activity.elevationGainM)} m</p>}<p>{activity.caloriesBurned === null ? t("Energy not recorded") : `${number(activity.caloriesBurned)} kcal burned${activity.energyIsEstimate ? ` · ${t("estimate")}` : ""}`}</p>{activity.notes && <p className="text-muted-foreground">{activity.notes}</p>}</CardContent>
          </Card>}</div>;
      })}</div>}
  </section>;
}
