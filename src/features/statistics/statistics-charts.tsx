"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import Link from "next/link";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StatisticsDashboardData } from "./aggregate";
import { useLocale } from "next-intl";
import { useCopy } from "@/i18n/copy";

const dateLabel = (value: string | number, locale: string) => {
  const text = String(value);
  const date = new Date(`${text.slice(0, 10)}T00:00:00.000Z`);
  return new Intl.DateTimeFormat(locale === "pl" ? "pl-PL" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
};

function NutritionTooltip({ active, payload, locale }: { active?: boolean; payload?: readonly { payload: StatisticsDashboardData["dailyNutrition"][number] }[]; locale: string }) {
  const t = useCopy();
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  return <div className="rounded-md border bg-card p-3 text-sm shadow-md"><p className="font-medium">{new Intl.DateTimeFormat(locale === "pl" ? "pl-PL" : "en-GB", { dateStyle: "long", timeZone: "UTC" }).format(new Date(`${day.date}T12:00:00Z`))}</p>{day.hasMeals && day.totals ? <div className="mt-1 space-y-0.5"><p>{day.totals.calories} kcal</p><p>{t("Protein")}: {day.totals.proteinG} g · {t("Carbohydrates")}: {day.totals.carbsG} g · {t("Fat")}: {day.totals.fatG} g</p></div> : <p className="mt-1 text-muted-foreground">{t("No meals recorded this day")}</p>}</div>;
}

export function StatisticsCharts({ data }: { data: StatisticsDashboardData }) {
  const locale = useLocale(); const t = useCopy();
  const numberFormat = new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB", { maximumFractionDigits: 1 });
  const router = useRouter();
  const nutritionData = useMemo(() => data.dailyNutrition.map((day) => ({
    ...day,
    calories: day.totals ? Number(day.totals.calories) : null,
    proteinG: day.totals ? Number(day.totals.proteinG) : null,
    carbsG: day.totals ? Number(day.totals.carbsG) : null,
    fatG: day.totals ? Number(day.totals.fatG) : null,
  })), [data.dailyNutrition]);
  const weightData = useMemo(() => data.weight.measurements.map((entry) => ({
    ...entry,
    timestamp: new Date(`${entry.date}T00:00:00.000Z`).getTime(),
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

  return <div className="grid gap-5 xl:grid-cols-2">
    <Card className="min-w-0"><CardHeader><CardTitle>{t("Daily calorie intake")}</CardTitle><p className="text-sm text-muted-foreground">{t("Bars appear only on days with recorded meals. Select a bar to open that journal day.")}</p></CardHeader><CardContent><div role="group" aria-label={t("Daily calories by date; days without meals are omitted from the bars")} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%"><BarChart data={nutritionData} margin={{ top: 8, right: 8, bottom: 4, left: -16 }} accessibilityLayer>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(value) => dateLabel(value, locale)} tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
        <YAxis width={56} tick={{ fontSize: 11 }} tickFormatter={(value: number) => numberFormat.format(value)} />
        <Tooltip content={<NutritionTooltip locale={locale} />} />
        <Bar dataKey="calories" name={t("Calories (kcal)")} fill="var(--color-primary)" radius={[4, 4, 0, 0]} cursor="pointer" onClick={navigateToDate} />
      </BarChart></ResponsiveContainer>
    </div><p className="mt-2 text-xs text-muted-foreground">{t("No bar means no meals were recorded. A recorded zero remains a real zero value.")}</p>
      {data.dailyNutrition.some((day) => day.hasMeals) && <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">{t("Open recorded meal days")}</summary><div className="mt-2 flex max-h-24 flex-wrap gap-2 overflow-y-auto">{data.dailyNutrition.filter((day) => day.hasMeals).map((day) => <Link key={day.date} href={`/journal/${day.date}`} className="rounded border px-2 py-1 text-xs hover:bg-muted">{day.date}</Link>)}</div></details>}
    </CardContent></Card>

    <Card className="min-w-0"><CardHeader><CardTitle>{t("Daily macronutrients")}</CardTitle><p className="text-sm text-muted-foreground">{t("Full-consumed-quantity totals; gaps represent days without meal records.")}</p></CardHeader><CardContent><div role="group" aria-label={t("Daily protein, carbohydrate, and fat in grams")} className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%"><LineChart data={nutritionData} margin={{ top: 8, right: 12, bottom: 4, left: -12 }} accessibilityLayer>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" tickFormatter={(value) => dateLabel(value, locale)} tick={{ fontSize: 11 }} interval="preserveStartEnd" minTickGap={24} />
        <YAxis width={52} tick={{ fontSize: 11 }} tickFormatter={(value: number) => numberFormat.format(value)} />
        <Tooltip content={<NutritionTooltip locale={locale} />} />
        <Line type="monotone" dataKey="proteinG" name={t("Protein (g)")} stroke="var(--color-chart-protein)" strokeWidth={2} dot={false} connectNulls={false} />
        <Line type="monotone" dataKey="carbsG" name={t("Carbohydrates (g)")} stroke="var(--color-chart-carbs)" strokeWidth={2} dot={false} connectNulls={false} />
        <Line type="monotone" dataKey="fatG" name={t("Fat (g)")} stroke="var(--color-chart-fat)" strokeWidth={2} dot={false} connectNulls={false} />
      </LineChart></ResponsiveContainer>
    </div><div className="mt-2 flex flex-wrap gap-4 text-xs"><span className="text-chart-protein">● {t("Protein")}</span><span className="text-chart-carbs">● {t("Carbohydrates")}</span><span className="text-chart-fat">● {t("Fat")}</span></div></CardContent></Card>

    <Card className="min-w-0 xl:col-span-2"><CardHeader><CardTitle>{t("Body weight")}</CardTitle><p className="text-sm text-muted-foreground">{t("Recorded measurements only. The vertical axis is zoomed to make small changes visible; it does not start at zero.")}</p></CardHeader><CardContent>
      {weightData.length === 0 ? <div className="flex h-48 items-center justify-center rounded-md bg-muted/50 text-center text-sm text-muted-foreground">{t("No weight measurements in this period")}</div> : <div role="group" aria-label={t("Recorded body weight measurements by actual date")} className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%"><LineChart data={weightData} margin={{ top: 8, right: 12, bottom: 4, left: -8 }} accessibilityLayer>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis type="number" dataKey="timestamp" scale="time" domain={[data.period.startDate ? new Date(`${data.period.startDate}T00:00:00.000Z`).getTime() : "dataMin", data.period.endDate ? new Date(`${data.period.endDate}T00:00:00.000Z`).getTime() : "dataMax"]} tickFormatter={(value: number) => dateLabel(new Date(value).toISOString(), locale)} tick={{ fontSize: 11 }} minTickGap={28} />
          <YAxis domain={weightDomain} width={58} tick={{ fontSize: 11 }} tickFormatter={(value: number) => `${numberFormat.format(value)} kg`} />
          <Tooltip labelFormatter={(value) => dateLabel(new Date(Number(value)).toISOString(), locale)} formatter={(value) => [`${numberFormat.format(Number(value))} kg`, t("Weight")]} />
          <Line type="linear" dataKey="weight" name={t("Weight (kg)")} stroke="var(--color-primary)" strokeWidth={2} dot={{ r: 5, fill: "var(--color-primary)" }} activeDot={{ r: 7 }} connectNulls={false} />
        </LineChart></ResponsiveContainer>
      </div>}
      {weightData.length === 1 && <p className="mt-2 text-sm text-muted-foreground">{t("One measurement in this range; add another on a different day to see a trend.")}</p>}
      {weightData.length > 1 && <p className="mt-2 text-xs text-muted-foreground">{t("The line connects recorded measurements; no values are added for missing days.")}</p>}
    </CardContent></Card>
  </div>;
}
