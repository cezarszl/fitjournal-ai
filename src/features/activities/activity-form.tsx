"use client";

import { useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { timeInTimeZone } from "@/lib/dates/calendar-date";
import { formErrorText } from "@/features/journal/form-error";
import type { ActivityView } from "@/features/journal/service";
import { saveActivityAction } from "./actions";
import { adaptActivityForm, type ActivityFormInput } from "./form-adapter";
import { runningPace, runningPaceSeconds } from "./pace";
import { activityLabels } from "./labels";
import { useCopy } from "@/i18n/copy";
import { LocaleContext } from "@/i18n/copy";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";

export function ActivityForm({ date, timeZone, activity, onDone }: { date: string; timeZone: string; activity?: ActivityView; onDone: (saved?: boolean) => void }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const [type, setType] = useState<ActivityFormInput["type"]>(activity?.type ?? "RUN");
  const [startTime, setStartTime] = useState(activity?.startedAt ? timeInTimeZone(activity.startedAt, timeZone) : "");
  const [durationMinutes, setDurationMinutes] = useState(activity?.durationMinutes?.toString() ?? "");
  const [distanceKm, setDistanceKm] = useState(activity?.distanceKm ?? "");
  const [caloriesBurned, setCaloriesBurned] = useState(activity?.caloriesBurned ?? "");
  const [notes, setNotes] = useState(activity?.notes ?? "");
  const [error, setError] = useState("");
  const preservedSeconds = activity?.source === "STRAVA" && durationMinutes === activity.durationMinutes?.toString() ? activity.durationSeconds : null;
  const paceDistance = normalizeDecimalInput(distanceKm, locale);
  const pace = type === "RUN" ? (preservedSeconds !== null ? runningPaceSeconds(preservedSeconds, paceDistance) : runningPace(Number(normalizeDecimalInput(durationMinutes, locale)), paceDistance)) : null;
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    const input: ActivityFormInput = { id: activity?.id, date, type, startTime, durationMinutes, distanceKm, caloriesBurned, notes };
    const checked = adaptActivityForm(input, timeZone, locale);
      if (!checked.ok) { setError(formErrorText(checked.error, locale)); return; }
    submitting.current = true;
    startTransition(async () => {
      try {
        const result = await saveActivityAction({ ...input, distanceKm: normalizeDecimalInput(input.distanceKm, locale), caloriesBurned: normalizeDecimalInput(input.caloriesBurned, locale) });
        if (!result.ok) { setError(formErrorText(result.error, locale)); return; }
        router.refresh(); onDone(true);
      } catch { setError("Could not save the activity. Check your connection and try again."); }
      finally { submitting.current = false; }
    });
  }
  return <Card className="border-primary/30"><CardHeader><CardTitle>{activity ? t("Edit activity") : t("Add activity")}</CardTitle></CardHeader><CardContent>
    <form onSubmit={submit} className="space-y-4" noValidate>
      {activity?.source === "STRAVA" && <p className="sm:col-span-2 text-sm text-muted-foreground">{t("Moving time is an exact Strava value. The original Strava activity ID remains linked to prevent duplicate imports.")}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="activity-type">{t("Activity type")}</Label><select id="activity-type" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={type} onChange={(event) => { setType(event.target.value); if (event.target.value !== "RUN") setDistanceKm(""); }} disabled={pending}>{Object.entries(activityLabels).map(([value, label]) => <option key={value} value={value}>{t(label as never)}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="activity-time">{t("Start time (optional)")}</Label><Input id="activity-time" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} disabled={pending} /></div>
        <div className="space-y-2"><Label htmlFor="activity-duration">{t("Duration (minutes, optional)")}</Label><Input id="activity-duration" inputMode="numeric" value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} placeholder="45" disabled={pending} /><p className="text-xs text-muted-foreground">{activity?.source === "STRAVA" ? t("Leave unchanged to preserve the exact imported seconds; edit to replace with a manual minute value.") : ""}</p></div>
        {type === "RUN" && <div className="space-y-2"><Label htmlFor="activity-distance">{t("Distance (km, optional)")}</Label><Input id="activity-distance" inputMode="decimal" value={distanceKm} onChange={(event) => setDistanceKm(event.target.value)} placeholder="5.0" disabled={pending} /></div>}
        <div className="space-y-2"><Label htmlFor="activity-energy">{t("Estimated calories burned (optional)")}</Label><Input id="activity-energy" inputMode="decimal" value={caloriesBurned} onChange={(event) => setCaloriesBurned(event.target.value)} placeholder={t("Leave blank if unknown")} disabled={pending} /><p className="text-xs text-muted-foreground">{t("Any value you enter is marked as an estimate.")}</p></div>
      </div>
      {type === "RUN" && <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm">{t("Pace: ")}{pace ? `${pace} min/km` : t("Enter a positive duration and distance to see pace")}</p>}
      <div className="space-y-2"><Label htmlFor="activity-notes">{t("Notes (optional)")}</Label><Textarea id="activity-notes" value={notes} onChange={(event) => setNotes(event.target.value)} disabled={pending} /></div>
      {error && <p role="alert" className="whitespace-pre-line text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save activity")}</Button><Button type="button" variant="outline" onClick={() => onDone()} disabled={pending}>{t("Cancel")}</Button></div>
    </form>
  </CardContent></Card>;
}
