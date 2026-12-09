"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/dashboard/empty-state";
import type { StatisticsDashboardData } from "./aggregate";
import { useCopy } from "@/i18n/copy";

const localeTag = (locale: string) => locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB";
const dayDate = (value: string | number) => {
  const text = String(value).slice(0, 10);
  return new Date(`${text}T12:00:00.000Z`);
};
const dateLabel = (value: string | number, locale: string) => new Intl.DateTimeFormat(localeTag(locale), { day: "numeric", month: "short", timeZone: "UTC" }).format(dayDate(value));
const longDate = (value: string | number, locale: string) => new Intl.DateTimeFormat(localeTag(locale), { dateStyle: "long", timeZone: "UTC" }).format(dayDate(value));

type NutritionDay = StatisticsDashboardData["dailyNutrition"][number] & { calories: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null };
type ChartPayload<T> = { payload: T };

function NutritionTooltip({ active, payload, locale }: { active?: boolean; payload?: readonly ChartPayload<NutritionDay>[]; locale: string }) {
  const t = useCopy();
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  return <div className="max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
    <p className="font-semibold">{longDate(day.date, locale)}</p>
    {day.hasMeals && day.totals ? <div className="mt-2 space-y-1"><p>{t("Calories (kcal)")}: <span className="tabular-nums">{new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 }).format(Number(day.totals.calories))}</span></p><p>{t("Protein")}: {new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 }).format(Number(day.totals.proteinG))} g · {t("Carbohydrates")}: {new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 }).format(Number(day.totals.carbsG))} g · {t("Fat")}: {new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 }).format(Number(day.totals.fatG))} g</p></div> : <p className="mt-1 text-muted-foreground">{t("No meals recorded this day")}</p>}
  </div>;
}

function ActivityTooltip({ active, payload, locale }: { active?: boolean; payload?: readonly ChartPayload<StatisticsDashboardData["dailyActivity"][number] & { sessions: number | null }>[]; locale: string }) {
  const t = useCopy();
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  const number = new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 });
  return <div className="max-w-[min(20rem,calc(100vw-2rem))] rounded-xl border bg-popover p-3 text-sm text-popover-foreground shadow-lg">
    <p className="font-semibold">{longDate(day.date, locale)}</p>
    {day.hasActivityRecords ? <div className="mt-2 space-y-1"><p>{t("{count} session(s)", { count: day.sessionCount })}</p><p>{t("{minutes} known exercise minutes", { minutes: number.format(day.knownDurationMinutes) })}</p>{Number(day.runningDistanceKm) > 0 && <p>{t("Running distance")}: {number.format(Number(day.runningDistanceKm))} km</p>}</div> : <p className="mt-1 text-muted-foreground">{t("No exercise recorded this day")}</p>}
  </div>;
}

export function StatisticsCharts({ data, locale, section }: { data: StatisticsDashboardData; locale: string; section: "nutrition" | "activity" | "weight" }) {
  const t = useCopy();
  const numberFormat = new Intl.NumberFormat(localeTag(locale), { maximumFractionDigits: 1 });
  const router = useRouter();
  const nutritionData = useMemo(() => data.dailyNutrition.map((day) => ({
    ...day,
    calories: day.totals ? Number(day.totals.calories) : null,
    proteinG: day.totals ? Number(day.totals.proteinG) : null,
    carbsG: day.totals ? Number(day.totals.carbsG) : null,
    fatG: day.totals ? Number(day.totals.fatG) : null,
  })), [data.dailyNutrition]);
  const activityData = useMemo(() => data.dailyActivity.map((day) => ({ ...day, sessions: day.hasActivityRecords ? day.sessionCount : null })), [data.dailyActivity]);
  const weightData = useMemo(() => data.weight.measurements.map((entry) => ({
    ...entry,
    timestamp: new Date(`${entry.date}T12:00:00.000Z`).getTime(),
    weight: Number(entry.weightKg),
  })), [data.weight.measurements]);
  const weightDomain = useMemo(() => {
    if (!weightData.length) return [0, 1] as [number, number];
    const values = weightData.map((entry) => entry.weight);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const padding = Math.max((max - min) * 0.15, 0.3);
    return [min - padding, max + padding] as [number, number];
  }, [weightData]);
  const navigateToDate = (entry: unknown) => {
    if (entry && typeof entry === "object" && "payload" in entry) {
      const payload = (entry as { payload?: { date?: unknown } }).payload;
      if (typeof payload?.date === "string") router.push(`/journal/${payload.date}`);
    }
  };
  const caloriesAvailable = data.dailyNutrition.some((day) => day.hasMeals);
  const activityAvailable = data.dailyActivity.some((day) => day.hasActivityRecords);

  return <div className={`grid min-w-0 gap-4 ${section === "nutrition" ? "xl:grid-cols-2" : ""}`}>
    {section === "nutrition" && <>
    <Card className="min-w-0 rounded-2xl"><CardHeader className="px-4 sm:px-6"><CardTitle>{t("Daily calorie intake")}</CardTitle><p className="text-sm text-muted-foreground">{t("Bars appear only on days with recorded meals. Select a bar to open that journal day.")}</p></CardHeader><CardContent className="min-w-0 px-3 sm:px-6">
      {!caloriesAvailable ? <EmptyState title={t("No nutrition data for this period")} description={t("Nutrition averages exclude days without meals.")} /> : <>
        <div role="group" aria-label={t("Daily calories by date; days without meals are omitted from the bars")} className="h-56 min-w-0 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%"><BarChart data={nutritionData} margin={{ top: 8, right: 4, bottom: 4, left: -18 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={(value) => dateLabel(value, locale)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" minTickGap={24} axisLine={false} tickLine={false} />
            <YAxis width={52} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={(value: number) => numberFormat.format(value)} axisLine={false} tickLine={false} />
            <Tooltip content={<NutritionTooltip locale={locale} />} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
            <Bar dataKey="calories" name={t("Calories (kcal)")} fill="var(--color-primary)" radius={[5, 5, 0, 0]} cursor="pointer" onClick={navigateToDate} maxBarSize={32} />
          </BarChart></ResponsiveContainer>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"><span>{t("No bar means no meals were recorded. A recorded zero remains a real zero value.")}</span><Link href={`/journal/${data.period.endDate}`} className="font-medium text-primary underline-offset-4 hover:underline">{t("Open journal for {date}", { date: dateLabel(data.period.endDate, locale) })}</Link></div>
      </>}
    </CardContent></Card>

    <Card className="min-w-0 rounded-2xl"><CardHeader className="px-4 sm:px-6"><CardTitle>{t("Daily macronutrients")}</CardTitle><p className="text-sm text-muted-foreground">{t("Full-consumed-quantity totals; gaps represent days without meal records.")}</p></CardHeader><CardContent className="min-w-0 px-3 sm:px-6">
      {!caloriesAvailable ? <EmptyState title={t("No nutrition data for this period")} /> : <>
        <div role="group" aria-label={t("Daily protein, carbohydrate, and fat in grams")} className="h-56 min-w-0 w-full sm:h-64">
          <ResponsiveContainer width="100%" height="100%"><LineChart data={nutritionData} margin={{ top: 8, right: 8, bottom: 4, left: -18 }} accessibilityLayer>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
            <XAxis dataKey="date" tickFormatter={(value) => dateLabel(value, locale)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" minTickGap={24} axisLine={false} tickLine={false} />
            <YAxis width={52} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={(value: number) => numberFormat.format(value)} axisLine={false} tickLine={false} />
            <Tooltip content={<NutritionTooltip locale={locale} />} />
            <Line type="monotone" dataKey="proteinG" name={t("Protein (g)")} stroke="var(--color-chart-protein)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} connectNulls={false} />
            <Line type="monotone" dataKey="carbsG" name={t("Carbohydrates (g)")} stroke="var(--color-chart-carbs)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} connectNulls={false} />
            <Line type="monotone" dataKey="fatG" name={t("Fat (g)")} stroke="var(--color-chart-fat)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} connectNulls={false} />
          </LineChart></ResponsiveContainer>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium"><span className="inline-flex items-center gap-2 text-foreground"><span aria-hidden="true" className="size-2.5 rounded-full bg-chart-protein" />{t("Protein")}</span><span className="inline-flex items-center gap-2 text-foreground"><span aria-hidden="true" className="size-2.5 rounded-full bg-chart-carbs" />{t("Carbohydrates")}</span><span className="inline-flex items-center gap-2 text-foreground"><span aria-hidden="true" className="size-2.5 rounded-full bg-chart-fat" />{t("Fat")}</span></div>
      </>}
    </CardContent></Card>
    </>}

    {section === "activity" && <Card className="min-w-0 rounded-2xl"><CardHeader className="px-4 sm:px-6"><CardTitle>{t("Daily training")}</CardTitle><p className="text-sm text-muted-foreground">{t("Workout count by day from manual and Strava journal entries.")}</p></CardHeader><CardContent className="min-w-0 px-3 sm:px-6">
      {!activityAvailable ? <EmptyState title={t("No exercise recorded in this period")} description={t("Activities will appear here after they are added to the journal.")} /> : <div role="group" aria-label={t("Daily activity sessions by date")} className="h-56 min-w-0 w-full sm:h-64">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={activityData} margin={{ top: 8, right: 4, bottom: 4, left: -18 }} accessibilityLayer>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis dataKey="date" tickFormatter={(value) => dateLabel(value, locale)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} interval="preserveStartEnd" minTickGap={24} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} width={52} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
          <Tooltip content={<ActivityTooltip locale={locale} />} cursor={{ fill: "var(--muted)", opacity: 0.5 }} />
          <Bar dataKey="sessions" name={t("Activity sessions")} fill="var(--color-primary)" radius={[5, 5, 0, 0]} cursor="pointer" onClick={navigateToDate} maxBarSize={32} />
        </BarChart></ResponsiveContainer>
      </div>}
      {activityAvailable && <div className="mt-2 flex flex-wrap gap-2">{data.dailyActivity.filter((day) => day.hasActivityRecords).map((day) => <Link key={day.date} href={`/journal/${day.date}`} className="rounded-lg border bg-background px-2.5 py-1.5 text-xs tabular-nums text-muted-foreground hover:border-primary hover:text-primary">{dateLabel(day.date, locale)}</Link>)}</div>}
    </CardContent></Card>}

    {section === "weight" && <Card className="min-w-0 rounded-2xl"><CardHeader className="px-4 sm:px-6"><CardTitle>{t("Body weight")}</CardTitle><p className="text-sm text-muted-foreground">{t("Recorded measurements only. The vertical axis is zoomed to make small changes visible; it does not start at zero.")}</p></CardHeader><CardContent className="min-w-0 px-3 sm:px-6">
      {weightData.length === 0 ? <EmptyState title={t("No weight measurements in this period")} /> : <div role="group" aria-label={t("Recorded body weight measurements by actual date")} className="h-56 min-w-0 w-full sm:h-64">
        <ResponsiveContainer width="100%" height="100%"><LineChart data={weightData} margin={{ top: 8, right: 8, bottom: 4, left: -10 }} accessibilityLayer>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
          <XAxis type="number" dataKey="timestamp" scale="time" domain={[data.period.startDate ? new Date(`${data.period.startDate}T12:00:00.000Z`).getTime() : "dataMin", data.period.endDate ? new Date(`${data.period.endDate}T12:00:00.000Z`).getTime() : "dataMax"]} tickFormatter={(value: number) => dateLabel(new Date(value).toISOString(), locale)} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} minTickGap={28} axisLine={false} tickLine={false} />
          <YAxis domain={weightDomain} width={58} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} tickFormatter={(value: number) => `${numberFormat.format(value)} kg`} axisLine={false} tickLine={false} />
          <Tooltip labelFormatter={(value) => longDate(new Date(Number(value)).toISOString(), locale)} formatter={(value) => [`${numberFormat.format(Number(value))} kg`, t("Weight")]} />
          {data.weight.targetWeightKg !== null && Number(data.weight.targetWeightKg) >= weightDomain[0] && Number(data.weight.targetWeightKg) <= weightDomain[1] && <ReferenceLine y={Number(data.weight.targetWeightKg)} stroke="var(--color-chart-carbs)" strokeDasharray="5 4" label={{ value: `${t("Target weight")}: ${numberFormat.format(Number(data.weight.targetWeightKg))} kg`, fill: "var(--muted-foreground)", fontSize: 11, position: "insideTopRight" }} />}
          <Line type="linear" dataKey="weight" name={t("Weight (kg)")} stroke="var(--color-primary)" strokeWidth={2.5} dot={{ r: 5, fill: "var(--color-primary)" }} activeDot={{ r: 7 }} connectNulls={false} />
        </LineChart></ResponsiveContainer>
      </div>}
      {data.weight.targetWeightKg !== null && <p className="mb-2 text-sm font-medium">{t("Configured weight target")}: {numberFormat.format(Number(data.weight.targetWeightKg))} kg</p>}
      {weightData.length === 1 && <p className="mt-2 text-sm text-muted-foreground">{t("One measurement in this range; add another on a different day to see a trend.")}</p>}
      {weightData.length > 1 && <p className="mt-2 text-xs text-muted-foreground">{t("The line connects recorded measurements; no values are added for missing days.")}</p>}
      {weightData.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{data.weight.measurements.map((entry) => <Link key={entry.date} href={`/journal/${entry.date}`} className="rounded-lg border bg-background px-2.5 py-1.5 text-xs text-muted-foreground hover:border-primary hover:text-primary">{dateLabel(entry.date, locale)} · {numberFormat.format(Number(entry.weightKg))} kg</Link>)}</div>}
    </CardContent></Card>}
  </div>;
}
