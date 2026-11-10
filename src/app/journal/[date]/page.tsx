import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { DateNavigation } from "@/features/journal/date-navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { journal } from "@/features/journal/server";
import { MealList } from "@/features/meals/meal-list";
import { ActivityList } from "@/features/activities/activity-list";
import { WeightSection } from "@/features/weight/weight-section";
import { QuickEntry } from "@/features/quick-entry/quick-entry";
import { SectionNavigation } from "@/features/journal/section-navigation";
import { goals } from "@/features/goals/server";
import { dailyGoalProgress } from "@/features/goals/progress";
import { CoachPanel } from "@/features/coach/coach-panel";
import { statistics } from "@/features/statistics/server";
import { foodLibrary } from "@/features/foods/server";
import { TemplateApplier } from "@/features/foods/template-applier";
import {
  calendarDateSchema,
  formatCalendarDate,
} from "@/lib/dates/calendar-date";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";

export const dynamic = "force-dynamic";

export default async function JournalPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!calendarDateSchema.safeParse(date).success) notFound();
  const [localeValue, result, historyResult, timeZone, goalsResult, productsResult, templatesResult] = await Promise.all([
    getLocale(),
    journal.getDailyJournal({ date }),
    journal.getWeightHistory(),
    localTimeZone(),
    goals.get(),
    foodLibrary.listProducts(),
    foodLibrary.listTemplates(),
  ]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  if (!result.ok)
    return (
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-semibold">FitJournal AI</h1>
        <p
          role="alert"
          className="mt-6 rounded-md border border-destructive p-4"
        >
          {result.error.message}
        </p>
      </main>
    );
  const { meals, activities, weight, totals } = result.value;
  const weeklyRunStats = goalsResult.ok && goalsResult.value?.weeklyRunningDistanceKm
    ? await statistics.getDashboardEndingOn("7d", date)
    : null;
  const nutrients = [
    { label: t("Calories"), value: totals.calories, unit: "kcal" },
    { label: t("Protein"), value: totals.proteinG, unit: "g" },
    { label: t("Carbohydrates"), value: totals.carbsG, unit: "g" },
    { label: t("Fat"), value: totals.fatG, unit: "g" },
  ];
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-5">
        <div>
          <p className="text-sm font-medium tracking-wide text-primary">
            FITJOURNAL AI
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {t("Daily journal")}
          </h1>
          <p className="mt-1 text-muted-foreground">
            {formatCalendarDate(date, locale === "pl" ? "pl-PL" : "en-GB")} · {timeZone}
          </p>
        </div>
        <SectionNavigation journalDate={date} />
        <DateNavigation date={date} />
      </header>
      <section aria-labelledby="totals-heading" className="space-y-3">
        <h2 id="totals-heading" className="text-lg font-semibold">
          {t("Daily nutrition")}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {nutrients.map(({ label, value, unit }) => (
            <Card key={label}>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {value}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {unit}
                  </span>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <QuickEntry key={`quick-${date}`} date={date} />
      {goalsResult.ok && goalsResult.value && <section aria-labelledby="goal-progress-heading" className="space-y-3"><div><h2 id="goal-progress-heading" className="text-lg font-semibold">{t("Personal goal comparisons")}</h2><p className="text-sm text-muted-foreground">{t("Tracking comparisons only; targets are not recommendations. No meal records means intake is unknown.")}</p></div><div className="grid gap-3 sm:grid-cols-2">{dailyGoalProgress(goalsResult.value, totals, meals.length > 0).map((item) => <Card key={item.label}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{t(item.label as Parameters<typeof copyFor>[1])}</p><p className="mt-1 font-medium tabular-nums">{item.actual === null ? t("No food records") : `${item.actual} / ${item.target} ${item.unit}`}</p></CardContent></Card>)}{goalsResult.value.targetWeightKg && <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">{t("Target weight")}</p><p className="mt-1 font-medium tabular-nums">{weight ? `${weight.weightKg} / ${goalsResult.value.targetWeightKg} kg` : t("No weight entry for this date")}</p></CardContent></Card>}{goalsResult.value.weeklyRunningDistanceKm && <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">{t("Running distance · 7 days ending {date}", { date })}</p><p className="mt-1 font-medium tabular-nums">{weeklyRunStats?.ok ? weeklyRunStats.value.activities.runningCount === 0 ? t("No running records") : `${weeklyRunStats.value.activities.runningDistanceKm} / ${goalsResult.value.weeklyRunningDistanceKm} km` : t("Could not load running records")}</p></CardContent></Card>}</div></section>}
      <CoachPanel key={`coach-${date}`} date={date} />
      {templatesResult.ok && <TemplateApplier date={date} templates={templatesResult.value} products={productsResult.ok ? productsResult.value : []} />}
      <MealList
        key={`meals-${date}`}
        date={date}
        timeZone={timeZone}
        meals={meals}
        products={productsResult.ok ? productsResult.value : []}
      />
      <ActivityList
        key={`activities-${date}`}
        date={date}
        timeZone={timeZone}
        activities={activities}
      />
      <WeightSection
        key={`weight-${date}`}
        date={date}
        weight={weight}
        history={historyResult.ok ? historyResult.value.slice(0, 8) : []}
        historyError={
          historyResult.ok ? undefined : historyResult.error.message
        }
      />
    </main>
  );
}
