import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { SectionNavigation } from "@/features/journal/section-navigation";
import { statistics } from "@/features/statistics/server";
import { StatisticsCharts } from "@/features/statistics/statistics-charts";
import { statisticsRangeSchema, statisticsRangeHref, type StatisticsRange } from "@/features/statistics/range";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { getLocale } from "next-intl/server";
import { copyFor, formatNumber } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";

export const dynamic = "force-dynamic";

const rangeLabels: Record<StatisticsRange, "7 days" | "30 days" | "90 days"> = { "7d": "7 days", "30d": "30 days", "90d": "90 days" };

export default async function StatisticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const params = await searchParams;
  const parsedRange = statisticsRangeSchema.safeParse(params.range);
  const range = parsedRange.success ? parsedRange.data : "30d";
  const [result, timeZone, localeValue] = await Promise.all([statistics.getDashboard(range), localTimeZone(), getLocale()]);
  const locale = parseLocale(localeValue); const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const number = (value: string | number, digits = 1) => formatNumber(value, locale, { maximumFractionDigits: digits });
  const today = todayInTimeZone(timeZone);

  return <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
    <header className="space-y-5">
      <div><p className="text-sm font-medium tracking-wide text-primary">FITJOURNAL AI</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">{t("Statistics")}</h1><p className="mt-1 text-muted-foreground">{t("Real journal records · dates use {zone}", { zone: timeZone })}</p></div>
      <SectionNavigation journalDate={today} />
      <nav aria-label={t("Statistics date range")} className="flex flex-wrap gap-2">
        {(Object.keys(rangeLabels) as StatisticsRange[]).map((option) => <Link key={option} href={statisticsRangeHref(option)} aria-current={range === option ? "page" : undefined} className={`rounded-md border px-3 py-2 text-sm ${range === option ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{t(rangeLabels[option])}</Link>)}
      </nav>
    </header>

    {!result.ok ? <Card><CardContent role="alert" className="p-5">{result.error.message}</CardContent></Card> : <>
      <p className="text-sm text-muted-foreground">{t(rangeLabels[range])}: {result.value.period.startDate} – {result.value.period.endDate}</p>
      <section aria-labelledby="overview-heading" className="space-y-3">
        <div><h2 id="overview-heading" className="text-xl font-semibold">{t("Overview")}</h2><p className="text-sm text-muted-foreground">{t("Nutrition averages exclude days without meals.")}</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([
            ["Average calories", result.value.averages ? `${number(result.value.averages.calories)} kcal` : t("No meal data"), t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })],
            ["Average protein", result.value.averages ? `${number(result.value.averages.proteinG)} g` : t("No meal data"), t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })],
            ["Average carbohydrates", result.value.averages ? `${number(result.value.averages.carbsG)} g` : t("No meal data"), t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })],
            ["Average fat", result.value.averages ? `${number(result.value.averages.fatG)} g` : t("No meal data"), t("Per meal-recorded day · {count} day(s)", { count: result.value.coverage.mealDays })],
          ] as const).map(([label, value, note]) => <Kpi key={label} label={t(label)} value={value} note={note} />)}
          <Kpi label={t("Latest weight")} value={result.value.weight.latest ? `${number(result.value.weight.latest.weightKg, 2)} kg` : t("No weight data")} note={result.value.weight.latest ? t("Recorded {date}", { date: result.value.weight.latest.date }) : t("No measurements recorded yet")} detail={result.value.weight.latest && result.value.weight.previous ? t("{change} kg since {date}", { change: `${Number(result.value.weight.changeKg) > 0 ? "+" : ""}${number(result.value.weight.changeKg!, 2)}`, date: result.value.weight.previous.date }) : result.value.weight.latest ? t("One measurement available; no previous reading to compare") : undefined} />
          <Kpi label={t("Running distance")} value={`${number(result.value.activities.runningDistanceKm, 2)} km`} note={t("{count} running session(s) in range", { count: result.value.activities.runningCount })} detail={result.value.activities.averageRunningPace ? t("Weighted average pace {pace} min/km · {count} complete run(s)", { pace: result.value.activities.averageRunningPace, count: result.value.activities.pacedRuns }) : t("No runs with both duration and distance")} />
          <Kpi label={t("Activity sessions")} value={number(result.value.activities.sessionCount, 0)} note={t("{minutes} known exercise minutes", { minutes: number(result.value.activities.knownDurationMinutes, 0) })} detail={t("Minutes include only activities with a recorded duration.")} />
          <Kpi label={t("Meal data coverage")} value={t("{days} / {total} days", { days: result.value.coverage.mealDays, total: result.value.coverage.rangeDays })} note={t("Days with at least one recorded meal")} />
        </div>
      </section>

      <StatisticsCharts data={result.value} />

      <section aria-labelledby="activity-heading" className="space-y-3">
        <div><h2 id="activity-heading" className="text-xl font-semibold">{t("Activity breakdown")}</h2><p className="text-sm text-muted-foreground">{t("Counts include all sessions. Known durations are totaled independently from running distance.")}</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.entries(result.value.activities.byType) as [keyof typeof result.value.activities.byType, { count: number; durationMinutes: number }][]).map(([type, totals]) => <Kpi key={type} label={t(type)} value={t("{count} session(s)", { count: totals.count })} note={t("{count} known minute(s)", { count: number(totals.durationMinutes, 0) })} />)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kpi label={t("Running pace coverage")} value={result.value.activities.averageRunningPace ? `${result.value.activities.averageRunningPace} min/km` : t("Not available")} note={t("Weighted across {count} run(s) with both positive duration and distance", { count: result.value.activities.pacedRuns })} detail={t("{count} run(s) have distance; incomplete runs are excluded from pace only.", { count: result.value.activities.runsWithDistance })} />
          <Kpi label={t("Recorded exercise energy estimates")} value={result.value.activities.recordedBurnEstimates.calories === null ? t("No estimates recorded") : `${number(result.value.activities.recordedBurnEstimates.calories)} kcal`} note={t("{count} manually recorded estimate(s); no calories are inferred", { count: result.value.activities.recordedBurnEstimates.count })} />
        </div>
      </section>
    </>}
  </main>;
}

function Kpi({ label, value, note, detail }: { label: string; value: string; note: string; detail?: string }) {
  return <Card><CardContent className="h-full p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{note}</p>{detail && <p className="mt-2 text-xs text-muted-foreground">{detail}</p>}</CardContent></Card>;
}
