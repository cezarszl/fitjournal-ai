"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveGoalsAction } from "./actions";
import type { GoalsView } from "./service";
import { useCopy } from "@/i18n/copy";

const fields: {
  key: keyof GoalsView;
  label: string;
  unit: string;
  step: string;
}[] = [
  { key: "dailyCalories", label: "Daily calories", unit: "kcal", step: "0.01" },
  { key: "dailyProteinG", label: "Daily protein", unit: "g", step: "0.01" },
  { key: "dailyCarbsG", label: "Daily carbohydrates", unit: "g", step: "0.01" },
  { key: "dailyFatG", label: "Daily fat", unit: "g", step: "0.01" },
  {
    key: "targetWeightKg",
    label: "Target body weight",
    unit: "kg",
    step: "0.01",
  },
  {
    key: "weeklyRunningDistanceKm",
    label: "Weekly running distance",
    unit: "km",
    step: "0.001",
  },
];
export function GoalsForm({ initial }: { initial: GoalsView | null }) {
  const t = useCopy();
  const [values, setValues] = useState<GoalsView>(
    initial ??
      (Object.fromEntries(fields.map(({ key }) => [key, null])) as GoalsView),
  );
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    startTransition(async () => {
      const result = await saveGoalsAction(values);
      setMessage(result.ok ? t("Goals saved.") : result.error.message);
      if (result.ok)
        setValues(
          result.value ??
            (Object.fromEntries(
              fields.map(({ key }) => [key, null]),
            ) as GoalsView),
        );
    });
  }
  return (
    <form onSubmit={submit} className="space-y-6">
      <p className="text-sm text-muted-foreground">
        {t("Targets are personal tracking settings, not intake recommendations. Leave any target blank to disable it. Nutrition targets are independent.")}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ key, label, unit, step }) => (
          <label key={key} className="space-y-2 text-sm font-medium">
            {t(label as never)}
            <div className="flex items-center gap-2">
              <Input
                aria-label={label}
                type="number"
                min="0"
                step={step}
                inputMode="decimal"
                value={values[key] ?? ""}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [key]: e.target.value || null }))
                }
              />
              <span className="w-10 text-muted-foreground">{unit}</span>
            </div>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? t("Saving…") : t("Save targets")}
        </Button>
        <p
          aria-live="polite"
          role={message && message !== "Goals saved." ? "alert" : "status"}
          className="text-sm text-muted-foreground"
        >
          {message}
        </p>
      </div>
    </form>
  );
}
