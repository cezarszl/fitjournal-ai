import Link from "next/link";
import { Flame, Leaf } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ProgressBar } from "@/components/dashboard/progress-bar";
import { SectionHeader } from "@/components/dashboard/page-header";
import { dailyGoalProgress } from "@/features/goals/progress";
import type { GoalsView } from "@/features/goals/service";
import type { NutritionTotals } from "@/lib/nutrition/totals";
import { copyFor, formatNumber } from "@/i18n/shared";
import type { Locale } from "@/i18n/shared";

export function DailyNutritionSummary({ locale, totals, goals, hasMeals }: {
  locale: Locale;
  totals: NutritionTotals;
  goals: GoalsView | null;
  hasMeals: boolean;
}) {
  const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const entries = dailyGoalProgress(goals, totals, hasMeals);
  const calorie = entries.find((entry) => entry.label === "Calories");
  const macros = entries.filter((entry) => entry.label !== "Calories");
  const format = (value: string) => formatNumber(value, locale, { maximumFractionDigits: 2 });
  const calorieTarget = calorie?.target;

  function goalMessage(entry: (typeof entries)[number]) {
    if (entry.target === null || entry.target === undefined) return t("No target configured");
    if (entry.actual === null) return t("Target {target} {unit} · no food records", { target: format(entry.target), unit: entry.unit });
    if (entry.exceededBy !== null) return t("Exceeded by {amount} {unit}", { amount: format(entry.exceededBy), unit: entry.unit });
    return t("Remaining {amount} {unit}", { amount: format(entry.remaining ?? "0"), unit: entry.unit });
  }

  function goalBar(entry: (typeof entries)[number], tone: "default" | "protein" | "carbs" | "fat" = "default") {
    if (entry.target === null || entry.target === undefined || entry.actual === null || entry.percent === null) return null;
    return <ProgressBar label={t(entry.label as Parameters<typeof copyFor>[1])} value={Number(entry.percent)} max={100} valueLabel={`${format(entry.actual)} / ${format(entry.target)} ${entry.unit}`} tone={tone} overTarget={entry.exceededBy !== null} />;
  }

  return <section aria-labelledby="daily-nutrition-heading" className="space-y-3">
    <SectionHeader id="daily-nutrition-heading" title={t("Daily nutrition")} description={t("Totals use saved nutrition for each full consumed quantity.")} />
    <Card className="overflow-hidden rounded-2xl border-primary/20 shadow-sm">
      <CardContent className="space-y-5 p-4 sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.8fr)]">
          <div className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl bg-secondary/55 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-secondary-foreground"><Flame aria-hidden="true" className="size-4" />{t("Calories consumed")}</div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="whitespace-nowrap text-4xl font-semibold tracking-tight tabular-nums text-foreground sm:text-5xl">{hasMeals ? format(totals.calories) : "—"}</span>
              <span className="whitespace-nowrap text-sm text-muted-foreground">kcal</span>
              {calorieTarget !== null && calorieTarget !== undefined && <span className="whitespace-nowrap text-sm text-muted-foreground">/ {format(calorieTarget)} {t("target")}</span>}
            </div>
            {!hasMeals ? <p className="text-sm text-muted-foreground">{t("No food records")}</p> : calorie ? <p className={`text-sm font-medium ${calorie.exceededBy !== null ? "text-destructive" : "text-primary"}`}>{goalMessage(calorie)}</p> : <p className="text-sm text-muted-foreground">{t("No target configured")}</p>}
            {calorie && goalBar(calorie)}
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
            {([
              { label: "Protein", key: "Protein", tone: "protein" as const, icon: "P" },
              { label: "Carbohydrates", key: "Carbohydrates", tone: "carbs" as const, icon: "C" },
              { label: "Fat", key: "Fat", tone: "fat" as const, icon: "F" },
            ]).map(({ label, key, tone, icon }) => {
              const entry = macros.find((item) => item.label === label);
              const target = entry?.target;
              const macroValue = label === "Protein" ? totals.proteinG : label === "Carbohydrates" ? totals.carbsG : totals.fatG;
              return <div key={label} className="flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-border/80 bg-card p-3 sm:p-4">
                <div className="flex items-center gap-2"><span className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold ${tone === "protein" ? "bg-chart-protein/10 text-chart-protein" : tone === "carbs" ? "bg-chart-carbs/10 text-chart-carbs" : "bg-chart-fat/10 text-chart-fat"}`}>{icon}</span><span className="text-sm font-medium text-muted-foreground">{t(key as Parameters<typeof copyFor>[1])}</span></div>
                <p className="text-2xl font-semibold tracking-tight tabular-nums"><span className="whitespace-nowrap">{hasMeals ? format(macroValue) : "—"}<span className="ml-1 text-sm font-normal text-muted-foreground">g</span></span></p>
                {entry && target !== null && target !== undefined ? <>
                  <p className={`text-xs font-medium ${entry.exceededBy !== null ? "text-destructive" : "text-muted-foreground"}`}>{goalMessage(entry)}</p>
                  {goalBar(entry, tone)}
                </> : <p className="text-xs text-muted-foreground">{hasMeals ? t("No target configured") : t("No food records")}</p>}
              </div>;
            })}
          </div>
        </div>
        {(!calorie || macros.length < 3) && <div className="flex items-center justify-between gap-3 border-t pt-3 text-sm">
          <p className="flex min-w-0 items-center gap-2 text-muted-foreground"><Leaf aria-hidden="true" className="size-4 shrink-0" /><span>{t("Nutrition targets are optional and independent.")}</span></p>
          <Link href="/goals" className="shrink-0 rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{t("Manage goals")}</Link>
        </div>}
      </CardContent>
    </Card>
  </section>;
}
