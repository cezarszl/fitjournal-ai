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
import { runningPace } from "./pace";

export function ActivityList({ date, timeZone, activities }: { date: string; timeZone: string; activities: ActivityView[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  function remove(id: string) {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await deleteActivityAction(id, date);
        if (!result.ok) { setError(result.error.message); return; }
        setNotice("Activity deleted."); router.refresh();
      } catch { setError("Could not delete the activity. Try again."); }
    });
  }
  const done = (saved?: boolean) => { setEditing(null); if (saved) setNotice("Activity saved."); };
  return <section className="space-y-4" aria-labelledby="activities-heading">
    <div className="flex items-center justify-between gap-4"><div><h2 id="activities-heading" className="text-2xl font-semibold">Activities</h2><p className="text-sm text-muted-foreground">Movement and training for this day</p></div><Button onClick={() => { setNotice(""); setEditing("new"); }}>Add activity</Button></div>
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing === "new" && <ActivityForm date={date} timeZone={timeZone} onDone={done} />}
    {activities.length === 0 ? <Card><CardContent className="py-10 text-center"><p className="font-medium">No activities recorded yet</p><p className="mt-1 text-sm text-muted-foreground">Add a run, tennis session, gym workout, or bodyweight workout.</p></CardContent></Card> :
      <div className="grid gap-4 lg:grid-cols-2">{activities.map((activity) => <div key={activity.id}>{editing === activity.id ? <ActivityForm date={date} timeZone={timeZone} activity={activity} onDone={done} /> : <Card><CardHeader className="flex flex-row items-start justify-between gap-3"><div><CardTitle>{activityLabels[activity.type]}</CardTitle>{activity.startedAt && <p className="mt-1 text-sm text-muted-foreground">Started {timeInTimeZone(activity.startedAt, timeZone)}</p>}</div><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => { setNotice(""); setEditing(activity.id); }}>Edit</Button><AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={pending}>Delete</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete {activityLabels[activity.type].toLowerCase()}?</AlertDialogTitle><AlertDialogDescription>This activity will be permanently removed.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={() => remove(activity.id)}>Delete activity</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></CardHeader><CardContent className="space-y-2 text-sm"><p>{[activity.durationMinutes && `${activity.durationMinutes} min`, activity.distanceKm && `${activity.distanceKm} km`, activity.type === "RUN" && runningPace(activity.durationMinutes, activity.distanceKm) && `${runningPace(activity.durationMinutes, activity.distanceKm)} min/km`].filter(Boolean).join(" · ") || "No duration or distance recorded"}</p><p>{activity.caloriesBurned === null ? "Energy not recorded" : `${activity.caloriesBurned} kcal burned${activity.energyIsEstimate ? " · estimate" : ""}`}</p>{activity.notes && <p className="text-muted-foreground">{activity.notes}</p>}</CardContent></Card>}</div>)}</div>}
  </section>;
}
