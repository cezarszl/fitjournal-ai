"use client";

import { useState, useTransition } from "react";
import { Activity, Flame, Footprints, Scale, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { saveGoalsAction } from "./actions";
import type { GoalsView } from "./service";
import { useCopy } from "@/i18n/copy";
import { useLocale } from "next-intl";
import type { Locale } from "@/i18n/shared";

const nutritionFields: { fieldKey: keyof GoalsView; label: string; unit: string; step: string }[] = [
  { fieldKey: "dailyCalories", label: "Daily calories", unit: "kcal", step: "0.01" },
  { fieldKey: "dailyProteinG", label: "Daily protein", unit: "g", step: "0.01" },
  { fieldKey: "dailyCarbsG", label: "Daily carbohydrates", unit: "g", step: "0.01" },
  { fieldKey: "dailyFatG", label: "Daily fat", unit: "g", step: "0.01" },
];
const bodyFields: { fieldKey: keyof GoalsView; label: string; unit: string; step: string }[] = [
  { fieldKey: "targetWeightKg", label: "Target body weight", unit: "kg", step: "0.01" },
  { fieldKey: "weeklyRunningDistanceKm", label: "Weekly running distance", unit: "km", step: "0.001" },
];
const fields = [...nutritionFields, ...bodyFields];
const emptyGoals = () => Object.fromEntries(fields.map(({ fieldKey }) => [fieldKey, null])) as GoalsView;

export function GoalsForm({ initial }: { initial: GoalsView | null }) {
  const t = useCopy();
  const locale = useLocale() as Locale;
  const [values, setValues] = useState<GoalsView>(initial ?? emptyGoals());
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isPending, startTransition] = useTransition();
  const configured = fields.filter(({ fieldKey }) => values[fieldKey] !== null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      const result = await saveGoalsAction(values);
      setIsError(!result.ok);
      if (result.ok) {
        setMessage(t("Goals saved."));
        setValues(result.value ?? emptyGoals());
      } else {
        const details = ("issues" in result.error ? result.error.issues : undefined)?.map((issue) => `${t((fields.find((field) => field.fieldKey === issue.path)?.label ?? "Goal value") as never)}: ${t(issue.message as never)}`).join(" · ");
        setMessage([t(result.error.message as never), details].filter(Boolean).join(" "));
      }
    });
  }

  return <div className="space-y-7">
    <section className="space-y-3" aria-labelledby="configured-goals-heading">
      <SectionHeader id="configured-goals-heading" title={t("Current targets")} description={t("Only the targets you set appear here. Empty fields stay disabled.")} />
      {configured.length === 0 ? <EmptyState icon={<Target className="size-5" />} title={t("No targets configured")} description={t("Add any targets you want to track. You can leave the rest blank.")} /> : <Card className="rounded-2xl"><CardContent className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {configured.map(({ fieldKey, label, unit }) => <div key={fieldKey} className="min-w-0 rounded-xl border bg-background/70 p-3"><p className="text-xs font-medium text-muted-foreground">{t(label as never)}</p><p className="mt-1 break-words text-xl font-semibold tabular-nums">{new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { maximumFractionDigits: 3 }).format(Number(values[fieldKey]))} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p></div>)}
      </CardContent></Card>}
    </section>

    <form onSubmit={submit} className="space-y-7">
      <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <SectionHeader title={t("Nutrition targets")} description={t("Set each nutrition target independently. These are tracking comparisons, not recommendations.")} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {nutritionFields.map((field) => <GoalField key={field.fieldKey} {...field} value={values[field.fieldKey]} onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))} />)}
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <SectionHeader title={t("Body and activity targets")} description={t("Optional long-term weight and weekly running targets.")} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {bodyFields.map((field) => <GoalField key={field.fieldKey} {...field} value={values[field.fieldKey]} onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" disabled={isPending} className="min-h-11 w-full sm:w-auto">{isPending ? t("Saving…") : t("Save targets")}</Button>
        {message && <p aria-live="polite" role={isError ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm ${isError ? "border border-destructive/30 bg-destructive/10 text-destructive" : "border border-primary/20 bg-secondary/50 text-foreground"}`}>{message}</p>}
      </div>
    </form>
  </div>;
}

function GoalField({ fieldKey, label, unit, step, value, onChange }: {
  fieldKey: keyof GoalsView; label: string; unit: string; step: string; value: string | null; onChange: (value: string | null) => void;
}) {
  const t = useCopy();
  const id = `goal-${fieldKey}`;
  const Icon = fieldKey === "dailyCalories" ? Flame : fieldKey === "targetWeightKg" ? Scale : fieldKey === "weeklyRunningDistanceKm" ? Footprints : Activity;
  return <label htmlFor={id} className="block min-w-0 space-y-2 rounded-xl border bg-background/60 p-3 text-sm font-medium transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
    <span className="flex min-w-0 items-center gap-2"><Icon aria-hidden="true" className="size-4 shrink-0 text-primary" /><span className="min-w-0 break-words">{t(label as never)}</span><span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{unit}</span></span>
    <span className="relative block"><Input id={id} aria-label={`${t(label as never)} (${unit})`} type="number" min="0" step={step} inputMode="decimal" value={value ?? ""} onChange={(event) => onChange(event.target.value || null)} className="h-11 tabular-nums" /></span>
    <span className="block text-xs font-normal text-muted-foreground">{t("Optional · leave blank to disable")}</span>
  </label>;
}
