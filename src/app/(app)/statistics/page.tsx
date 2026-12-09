import Link from "next/link";
import { CalendarDays, Dumbbell, Footprints, Scale, Utensils } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { statistics } from "@/features/statistics/server";
import { StatisticsCharts } from "@/features/statistics/statistics-charts";
import { statisticsRangeSchema, statisticsRangeHref, type StatisticsRange } from "@/features/statistics/range";
import { getLocale } from "next-intl/server";
import { copyFor, formatNumber, localizeMessage } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { MetricCard } from "@/components/dashboard/metric-card";
import { PageHeader, SectionHeader } from "@/components/dashboard/page-header";

export const dynamic = "force-dynamic";

const rangeLabels: Record<StatisticsRange, "7 days" | "30 days" | "90 days"> = { "7d": "7 days", "30d": "30 days", "90d": "90 days" };

function formatDateRange(start: string, end: string, locale: string) {
  const options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  const formatter = new Intl.DateTimeFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB", options);
  const date = (value: string) => formatter.format(new Date(`${value}T12:00:00.000Z`));
  return `${date(start)} – ${date(end)}`;
}

export default async function StatisticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const params = await searchParams;
  const parsedRange = statisticsRangeSchema.safeParse(params.range);
  const range = parsedRange.success ? parsedRange.data : "30d";
  const [result, timeZone, localeValue] = await Promise.all([statistics.getDashboard(range), localTimeZone(), getLocale()]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const number = (value: string | number, digits = 1) => formatNumber(value, locale, { maximumFractionDigits: digits });

  return <main className="mx-auto max-w-7xl space-y-8 px-4 py-6 sm:px-6 sm:py-8">
    <PageHeader title={t("Statistics")} eyebrow={t("Your progress")} description={t("Real journal records · dates use {zone}", { zone: timeZone })}
      actions={<nav aria-label={t("Statistics date range")} className="grid w-full grid-cols-3 rounded-xl border bg-card p-1 sm:w-auto">
        {(Object.keys(rangeLabels) as StatisticsRange[]).map((option) => <Link key={option} href={statisticsRangeHref(option)} aria-current={range === option ? "page" : undefined} className={`flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${range === option ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>{t(rangeLabels[option])}</Link>)}
      </nav>} />

    {!result.ok ? <Card><CardContent role="alert" className="p-5">{localizeMessage(locale, result.error.message)}</CardContent></Card> : <>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground" aria-live="polite">
        <CalendarDays aria-hidden="true" className="size-4 text-primary" />
        <span className="font-medium text-foreground">{t(rangeLabels[range])}</span>
        <span>{formatDateRange(result.value.period.startDate, result.value.period.endDate, locale)}</span>
      </div>

      <section aria-labelledby="overview-heading" className="space-y-4">
        <SectionHeader id="overview-heading" title={t("Overview")} description={t("Nutrition averages exclude days without meals.")} />
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <MetricCard icon={<Utensils className="size-4" />} label={t("Average calories")} value={result.value.averages ? <>{number(result.value.averages.calories)} <span className="text-base font-medium text-muted-foreground">kcal</span></> : t("No meal data")} note={t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })} />
          <MetricCard icon={<span className="font-bold text-xs">P</span>} label={t("Average protein")} value={result.value.averages ? <>{number(result.value.averages.proteinG)} <span className="text-base font-medium text-muted-foreground">g</span></> : t("No meal data")} note={t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })} />
          <MetricCard icon={<Footprints className="size-4" />} label={t("Running distance")} value={<>{number(result.value.activities.runningDistanceKm, 2)} <span className="text-base font-medium text-muted-foreground">km</span></>} note={t("{count} running session(s) in range", { count: result.value.activities.runningCount })} detail={result.value.activities.averageRunningPace ? t("Weighted average pace {pace} min/km · {count} complete run(s)", { pace: result.value.activities.averageRunningPace, count: result.value.activities.pacedRuns }) : t("No runs with both duration and distance")} />
          <MetricCard icon={<Dumbbell className="size-4" />} label={t("Activity sessions")} value={number(result.value.activities.sessionCount, 0)} note={t("{minutes} known exercise minutes", { minutes: number(result.value.activities.knownDurationMinutes, 0) })} detail={t("Minutes include only activities with a recorded duration.")} />
          <MetricCard icon={<Scale className="size-4" />} label={t("Latest weight")} value={result.value.weight.latest ? <>{number(result.value.weight.latest.weightKg, 2)} <span className="text-base font-medium text-muted-foreground">kg</span></> : t("No weight data")} note={result.value.weight.latest ? t("Recorded {date}", { date: formatDateRange(result.value.weight.latest.date, result.value.weight.latest.date, locale) }) : t("No measurements recorded yet")} detail={result.value.weight.latest && result.value.weight.previous ? t("{change} kg since {date}", { change: `${Number(result.value.weight.changeKg) > 0 ? "+" : ""}${number(result.value.weight.changeKg!, 2)}`, date: formatDateRange(result.value.weight.previous.date, result.value.weight.previous.date, locale) }) : result.value.weight.latest ? t("One measurement available; no previous reading to compare") : undefined} />
          <MetricCard icon={<CalendarDays className="size-4" />} label={t("Meal data coverage")} value={t("{days} / {total} days", { days: result.value.coverage.mealDays, total: result.value.coverage.rangeDays })} note={t("Days with at least one recorded meal")} detail={t("No meal record days are excluded from nutrition averages.")} />
        </div>
      </section>

      <section aria-labelledby="nutrition-heading" className="space-y-4">
        <SectionHeader id="nutrition-heading" title={t("Nutrition analytics")} description={t("Daily totals use saved values for each full consumed quantity.")} />
        <StatisticsCharts data={result.value} locale={locale} section="nutrition" />
        {result.value.averages && <div className="grid gap-3 sm:grid-cols-3">
          {([["Protein", result.value.averages.proteinG, "bg-chart-protein"], ["Carbohydrates", result.value.averages.carbsG, "bg-chart-carbs"], ["Fat", result.value.averages.fatG, "bg-chart-fat"]] as const).map(([label, value, color]) => <MetricCard key={label} label={t(label)} value={<>{number(value)} <span className="text-base font-medium text-muted-foreground">g</span></>} note={t("Average per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })} icon={<span aria-hidden="true" className={`size-3 rounded-full ${color}`} />} />)}
        </div>}
      </section>

      <section aria-labelledby="activity-heading" className="space-y-4">
        <SectionHeader id="activity-heading" title={t("Activity analytics")} description={t("Manual and Strava activities are counted together from the journal.")} />
        <StatisticsCharts data={result.value} locale={locale} section="activity" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.entries(result.value.activities.byType) as [keyof typeof result.value.activities.byType, { count: number; durationMinutes: number }][]).map(([type, totals]) => <MetricCard key={type} label={t(type)} value={t("{count} session(s)", { count: totals.count })} note={t("{count} known minute(s)", { count: number(totals.durationMinutes, 0) })} />)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard label={t("Running pace coverage")} value={result.value.activities.averageRunningPace ? <>{result.value.activities.averageRunningPace} <span className="text-base font-medium text-muted-foreground">min/km</span></> : t("Not available")} note={t("Weighted across {count} run(s) with both positive duration and distance", { count: result.value.activities.pacedRuns })} detail={t("{count} run(s) have distance; incomplete runs are excluded from pace only.", { count: result.value.activities.runsWithDistance })} />
          <MetricCard label={t("Recorded exercise energy estimates")} value={result.value.activities.recordedBurnEstimates.calories === null ? t("No estimates recorded") : <>{number(result.value.activities.recordedBurnEstimates.calories)} <span className="text-base font-medium text-muted-foreground">kcal</span></>} note={t("{count} manually recorded estimate(s); no calories are inferred", { count: result.value.activities.recordedBurnEstimates.count })} />
        </div>
      </section>

      <section aria-labelledby="weight-heading" className="space-y-4">
        <SectionHeader id="weight-heading" title={t("Weight analytics")} description={t("Actual weight measurements and an optional configured target.")} />
        <StatisticsCharts data={result.value} locale={locale} section="weight" />
      </section>
    </>}
  </main>;
}
