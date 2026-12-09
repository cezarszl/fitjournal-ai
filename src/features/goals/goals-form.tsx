"use client";

import { useState, useTransition } from "react";
import { Activity, Flame, Footprints, Scale, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SectionHeader } from "@/components/dashboard/page-header";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";
import { EmptyState } from "@/components/dashboard/empty-state";
import { saveGoalsAction } from "./actions";
import type { GoalsView } from "./service";
import { useCopy } from "@/i18n/copy";
import { useLocale } from "next-intl";
import type { Locale } from "@/i18n/shared";
import { formatValidationIssue } from "@/i18n/validation";
import type { ValidationIssue } from "@/lib/validation/issue";

const nutritionFields: { fieldKey: keyof GoalsView; label: string; unit: string }[] = [
  { fieldKey: "dailyCalories", label: "Daily calories", unit: "kcal" },
  { fieldKey: "dailyProteinG", label: "Daily protein", unit: "g" },
  { fieldKey: "dailyCarbsG", label: "Daily carbohydrates", unit: "g" },
  { fieldKey: "dailyFatG", label: "Daily fat", unit: "g" },
];
const bodyFields: { fieldKey: keyof GoalsView; label: string; unit: string }[] = [
  { fieldKey: "targetWeightKg", label: "Target body weight", unit: "kg" },
  { fieldKey: "weeklyRunningDistanceKm", label: "Weekly running distance", unit: "km" },
];
const fields = [...nutritionFields, ...bodyFields];
const emptyGoals = () => Object.fromEntries(fields.map(({ fieldKey }) => [fieldKey, null])) as GoalsView;

export function GoalsForm({ initial }: { initial: GoalsView | null }) {
  const t = useCopy();
  const locale = useLocale() as Locale;
  const [values, setValues] = useState<GoalsView>(initial ?? emptyGoals());
  const [message, setMessage] = useState("");
  const [issues, setIssues] = useState<ValidationIssue[]>([]);
  const [isError, setIsError] = useState(false);
  const [isPending, startTransition] = useTransition();
  const configured = fields.filter(({ fieldKey }) => values[fieldKey] !== null);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(""); setIssues([]);
    startTransition(async () => {
      const normalizedValues = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === null ? null : normalizeDecimalInput(value, locale)])) as GoalsView;
      const result = await saveGoalsAction(normalizedValues);
      setIsError(!result.ok);
      if (result.ok) {
        setIssues([]);
        setMessage(t("Goals saved."));
        setValues(result.value ?? emptyGoals());
      } else {
        setIssues("issues" in result.error ? result.error.issues ?? [] : []);
        setMessage(t("Please correct the highlighted fields."));
      }
    });
  }

  return <div className="space-y-7">
    <section className="space-y-3" aria-labelledby="configured-goals-heading">
      <SectionHeader id="configured-goals-heading" title={t("Current targets")} description={t("Only the targets you set appear here. Empty fields stay disabled.")} />
      {configured.length === 0 ? <EmptyState icon={<Target className="size-5" />} title={t("No targets configured")} description={t("Add any targets you want to track. You can leave the rest blank.")} /> : <Card className="rounded-2xl"><CardContent className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3">
        {configured.map(({ fieldKey, label, unit }) => <div key={fieldKey} className="min-w-0 rounded-xl border bg-background/70 p-3"><p className="text-xs font-medium text-muted-foreground">{t(label as never)}</p><p className="mt-1 break-words text-xl font-semibold tabular-nums">{new Intl.NumberFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 3 }).format(Number(values[fieldKey]))} <span className="text-sm font-medium text-muted-foreground">{unit}</span></p></div>)}
      </CardContent></Card>}
    </section>

    <form onSubmit={submit} className="space-y-7">
      <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <SectionHeader title={t("Nutrition targets")} description={t("Set each nutrition target independently. These are tracking comparisons, not recommendations.")} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {nutritionFields.map((field) => <GoalField key={field.fieldKey} {...field} locale={locale} issue={issues.find((issue) => issue.path === field.fieldKey)} value={values[field.fieldKey]} onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))} />)}
        </div>
      </div>
      <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
        <SectionHeader title={t("Body and activity targets")} description={t("Optional long-term weight and weekly running targets.")} />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {bodyFields.map((field) => <GoalField key={field.fieldKey} {...field} locale={locale} issue={issues.find((issue) => issue.path === field.fieldKey)} value={values[field.fieldKey]} onChange={(value) => setValues((current) => ({ ...current, [field.fieldKey]: value }))} />)}
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Button type="submit" disabled={isPending} className="min-h-11 w-full sm:w-auto">{isPending ? t("Saving…") : t("Save targets")}</Button>
        {message && <div aria-live="polite" role={isError ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm ${isError ? "border border-destructive/30 bg-destructive/10 text-destructive" : "border border-primary/20 bg-secondary/50 text-foreground"}`}>{message}{issues.length > 0 && <ul className="mt-1 list-inside list-disc">{issues.map((issue, index) => <li key={`${issue.path}-${index}`}>{formatValidationIssue(locale, issue)}</li>)}</ul>}</div>}
      </div>
    </form>
  </div>;
}

function GoalField({ fieldKey, label, unit, value, onChange, locale, issue }: {
  fieldKey: keyof GoalsView; label: string; unit: string; value: string | null; onChange: (value: string | null) => void; locale: Locale; issue?: ValidationIssue;
}) {
  const t = useCopy();
  const id = `goal-${fieldKey}`;
  const Icon = fieldKey === "dailyCalories" ? Flame : fieldKey === "targetWeightKg" ? Scale : fieldKey === "weeklyRunningDistanceKm" ? Footprints : Activity;
  return <label htmlFor={id} className="block min-w-0 space-y-2 rounded-xl border bg-background/60 p-3 text-sm font-medium transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
    <span className="flex min-w-0 items-center gap-2"><Icon aria-hidden="true" className="size-4 shrink-0 text-primary" /><span className="min-w-0 break-words">{t(label as never)}</span><span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground">{unit}</span></span>
    <span className="relative block"><Input id={id} aria-label={`${t(label as never)} (${unit})`} type="text" inputMode="decimal" value={value ?? ""} aria-invalid={Boolean(issue)} aria-describedby={issue ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value || null)} className="h-11 tabular-nums" />{issue && <span id={`${id}-error`} className="mt-1 block text-sm font-normal text-destructive">{formatValidationIssue(locale, issue)}</span>}</span>
    <span className="block text-xs font-normal text-muted-foreground">{t("Optional · leave blank to disable")}</span>
  </label>;
}
