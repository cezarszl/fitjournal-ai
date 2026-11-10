import { Card, CardContent } from "@/components/ui/card";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { goals } from "@/features/goals/server";
import { GoalsForm } from "@/features/goals/goals-form";
import { getLocale } from "next-intl/server";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { PageHeader } from "@/components/dashboard/page-header";
export const dynamic = "force-dynamic";
export default async function GoalsPage() { const [result, zone, localeValue] = await Promise.all([goals.get(), localTimeZone(), getLocale()]); const locale = parseLocale(localeValue); const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values); return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6"><PageHeader title={t("Personal goals")} description={t("Your tracking targets · {zone}", { zone })} /><Card className="rounded-2xl border-border/80 shadow-sm"><CardContent className="p-5">{result.ok ? <GoalsForm initial={result.value} /> : <p role="alert">{result.error.message}</p>}</CardContent></Card></main>; }
