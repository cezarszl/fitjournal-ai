import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { SectionNavigation } from "@/features/journal/section-navigation";
import { activityLabels } from "@/features/activities/labels";
import { statistics } from "@/features/statistics/server";
import { StatisticsCharts } from "@/features/statistics/statistics-charts";
import { statisticsRangeSchema, statisticsRangeHref, type StatisticsRange } from "@/features/statistics/range";
import { todayInTimeZone } from "@/lib/dates/calendar-date";

export const dynamic = "force-dynamic";

const rangeLabels: Record<StatisticsRange, string> = { "7d": "7 days", "30d": "30 days", "90d": "90 days" };
const formatNumber = (value: string | number, digits = 1) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(Number(value));

export default async function StatisticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const params = await searchParams;
  const parsedRange = statisticsRangeSchema.safeParse(params.range);
  const range = parsedRange.success ? parsedRange.data : "30d";
  const [result, timeZone] = await Promise.all([statistics.getDashboard(range), localTimeZone()]);
  const today = todayInTimeZone(timeZone);

  return <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
    <header className="space-y-5">
      <div><p className="text-sm font-medium tracking-wide text-primary">FITJOURNAL AI</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Statistics</h1><p className="mt-1 text-muted-foreground">Real journal records · dates use {timeZone}</p></div>
      <SectionNavigation journalDate={today} />
      <nav aria-label="Statistics date range" className="flex flex-wrap gap-2">
        {(Object.keys(rangeLabels) as StatisticsRange[]).map((option) => <Link key={option} href={statisticsRangeHref(option)} aria-current={range === option ? "page" : undefined} className={`rounded-md border px-3 py-2 text-sm ${range === option ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{rangeLabels[option]}</Link>)}
      </nav>
    </header>

    {!result.ok ? <Card><CardContent role="alert" className="p-5">{result.error.message}</CardContent></Card> : <>
      <p className="text-sm text-muted-foreground">{rangeLabels[range]}: {result.value.period.startDate} – {result.value.period.endDate}</p>
      <section aria-labelledby="overview-heading" className="space-y-3">
        <div><h2 id="overview-heading" className="text-xl font-semibold">Overview</h2><p className="text-sm text-muted-foreground">Nutrition averages exclude days without meals.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {([
            ["Average calories", result.value.averages ? `${formatNumber(result.value.averages.calories)} kcal` : "No meal data", `Per meal-recorded day · ${result.value.coverage.mealDays} day(s)`],
            ["Average protein", result.value.averages ? `${formatNumber(result.value.averages.proteinG)} g` : "No meal data", `Per meal-recorded day · ${result.value.coverage.mealDays} day(s)`],
            ["Average carbohydrates", result.value.averages ? `${formatNumber(result.value.averages.carbsG)} g` : "No meal data", `Per meal-recorded day · ${result.value.coverage.mealDays} day(s)`],
            ["Average fat", result.value.averages ? `${formatNumber(result.value.averages.fatG)} g` : "No meal data", `Per meal-recorded day · ${result.value.coverage.mealDays} day(s)`],
          ] as const).map(([label, value, note]) => <Kpi key={label} label={label} value={value} note={note} />)}
          <Kpi label="Latest weight" value={result.value.weight.latest ? `${formatNumber(result.value.weight.latest.weightKg, 2)} kg` : "No weight data"} note={result.value.weight.latest ? `Recorded ${result.value.weight.latest.date}` : "No measurements recorded yet"} detail={result.value.weight.latest && result.value.weight.previous ? `${Number(result.value.weight.changeKg) > 0 ? "+" : ""}${formatNumber(result.value.weight.changeKg!, 2)} kg since ${result.value.weight.previous.date}` : result.value.weight.latest ? "One measurement available; no previous reading to compare" : undefined} />
          <Kpi label="Running distance" value={`${formatNumber(result.value.activities.runningDistanceKm, 2)} km`} note={`${result.value.activities.runningCount} running session(s) in range`} detail={result.value.activities.averageRunningPace ? `Weighted average pace ${result.value.activities.averageRunningPace} min/km · ${result.value.activities.pacedRuns} complete run(s)` : "No runs with both duration and distance"} />
          <Kpi label="Activity sessions" value={String(result.value.activities.sessionCount)} note={`${result.value.activities.knownDurationMinutes} known exercise minutes`} detail="Minutes include only activities with a recorded duration." />
          <Kpi label="Meal data coverage" value={`${result.value.coverage.mealDays} / ${result.value.coverage.rangeDays} days`} note="Days with at least one recorded meal" />
        </div>
      </section>

      <StatisticsCharts data={result.value} />

      <section aria-labelledby="activity-heading" className="space-y-3">
        <div><h2 id="activity-heading" className="text-xl font-semibold">Activity breakdown</h2><p className="text-sm text-muted-foreground">Counts include all sessions. Known durations are totaled independently from running distance.</p></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.entries(result.value.activities.byType) as [keyof typeof result.value.activities.byType, { count: number; durationMinutes: number }][]).map(([type, totals]) => <Kpi key={type} label={activityLabels[type]} value={`${totals.count} session(s)`} note={`${totals.durationMinutes} known minute(s)`} />)}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Kpi label="Running pace coverage" value={result.value.activities.averageRunningPace ? `${result.value.activities.averageRunningPace} min/km` : "Not available"} note={`Weighted across ${result.value.activities.pacedRuns} run(s) with both positive duration and distance`} detail={`${result.value.activities.runsWithDistance} run(s) have distance; incomplete runs are excluded from pace only.`} />
          <Kpi label="Recorded exercise energy estimates" value={result.value.activities.recordedBurnEstimates.calories === null ? "No estimates recorded" : `${formatNumber(result.value.activities.recordedBurnEstimates.calories)} kcal`} note={`${result.value.activities.recordedBurnEstimates.count} manually recorded estimate(s); no calories are inferred`} />
        </div>
      </section>
    </>}
  </main>;
}

function Kpi({ label, value, note, detail }: { label: string; value: string; note: string; detail?: string }) {
  return <Card><CardContent className="h-full p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{note}</p>{detail && <p className="mt-2 text-xs text-muted-foreground">{detail}</p>}</CardContent></Card>;
}
