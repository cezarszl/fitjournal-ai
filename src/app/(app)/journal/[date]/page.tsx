import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/dashboard/page-header";
import { DateNavigation } from "@/features/journal/date-navigation";
import { DailyNutritionSummary } from "@/features/journal/daily-nutrition-summary";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { journal } from "@/features/journal/server";
import { MealList } from "@/features/meals/meal-list";
import { ActivityList } from "@/features/activities/activity-list";
import { WeightSection } from "@/features/weight/weight-section";
import { QuickEntry } from "@/features/quick-entry/quick-entry";
import { goals } from "@/features/goals/server";
import { CoachPanel } from "@/features/coach/coach-panel";
import { statistics } from "@/features/statistics/server";
import { foodLibrary } from "@/features/foods/server";
import { TemplateApplier } from "@/features/foods/template-applier";
import { calendarDateSchema, formatCalendarDate, todayInTimeZone } from "@/lib/dates/calendar-date";
import { copyFor, formatNumber, localizeMessage } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";

export const dynamic = "force-dynamic";

export default async function JournalPage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!calendarDateSchema.safeParse(date).success) notFound();
  const [localeValue, result, historyResult, timeZone, goalsResult, productsResult, templatesResult] = await Promise.all([
    getLocale(), journal.getDailyJournal({ date }), journal.getWeightHistory(), localTimeZone(),
    goals.get(), foodLibrary.listProducts(), foodLibrary.listTemplates(),
  ]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const number = (value: string) => formatNumber(value, locale, { maximumFractionDigits: 2 });
  if (!result.ok) return <main className="mx-auto max-w-5xl p-6"><h1 className="text-2xl font-semibold">{t("Daily journal")}</h1><p role="alert" className="mt-6 rounded-md border border-destructive p-4">{localizeMessage(locale, result.error.message)}</p></main>;

  const { meals, activities, weight, totals } = result.value;
  const configuredGoals = goalsResult.ok ? goalsResult.value : null;
  const weeklyRunStats = configuredGoals?.weeklyRunningDistanceKm ? await statistics.getDashboardEndingOn("7d", date) : null;
  const dateLabel = formatCalendarDate(date, locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB");

  return <main className="mx-auto max-w-6xl space-y-7 px-4 py-6 sm:px-6 sm:py-8">
    <div className="space-y-4"><PageHeader title={t("Daily journal")} description={`${dateLabel} · ${timeZone}`} /><DateNavigation date={date} today={todayInTimeZone(timeZone)} /></div>
    <DailyNutritionSummary locale={locale} totals={totals} goals={configuredGoals} hasMeals={meals.length > 0} />
    <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
      <div className="min-w-0 space-y-7">
        <MealList key={`meals-${date}`} date={date} timeZone={timeZone} meals={meals} products={productsResult.ok ? productsResult.value : []} />
        {templatesResult.ok && <TemplateApplier date={date} templates={templatesResult.value} products={productsResult.ok ? productsResult.value : []} />}
      </div>
      <div className="min-w-0 space-y-7">
        <ActivityList key={`activities-${date}`} date={date} timeZone={timeZone} activities={activities} />
        <WeightSection key={`weight-${date}`} date={date} weight={weight} history={historyResult.ok ? historyResult.value.slice(0, 8) : []} historyError={historyResult.ok ? undefined : localizeMessage(locale, historyResult.error.message)} />
      </div>
    </div>
    {configuredGoals && (configuredGoals.targetWeightKg || configuredGoals.weeklyRunningDistanceKm) && <section aria-labelledby="goal-progress-heading" className="space-y-3">
      <div><h2 id="goal-progress-heading" className="text-lg font-semibold">{t("Personal goal comparisons")}</h2><p className="text-sm text-muted-foreground">{t("Tracking comparisons only; targets are not recommendations. No meal records means intake is unknown.")}</p></div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {configuredGoals.targetWeightKg && <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-sm text-muted-foreground">{t("Target weight")}</p><p className="mt-1 break-words font-medium tabular-nums">{weight ? `${number(weight.weightKg)} / ${number(configuredGoals.targetWeightKg)} kg` : t("No weight entry for this date")}</p></CardContent></Card>}
        {configuredGoals.weeklyRunningDistanceKm && <Card className="rounded-2xl"><CardContent className="p-4"><p className="text-sm text-muted-foreground">{t("Running distance · 7 days ending {date}", { date: dateLabel })}</p><p className="mt-1 break-words font-medium tabular-nums">{weeklyRunStats?.ok ? weeklyRunStats.value.activities.runningCount === 0 ? t("No running records") : `${number(weeklyRunStats.value.activities.runningDistanceKm)} / ${number(configuredGoals.weeklyRunningDistanceKm)} km` : t("Could not load running records")}</p></CardContent></Card>}
      </div>
    </section>}
    <QuickEntry key={`quick-${date}`} date={date} />
    <CoachPanel key={`coach-${date}`} date={date} />
  </main>;
}
