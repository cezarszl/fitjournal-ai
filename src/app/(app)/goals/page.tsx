import { Card, CardContent } from "@/components/ui/card";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { goals } from "@/features/goals/server";
import { GoalsForm } from "@/features/goals/goals-form";
import { getLocale } from "next-intl/server";
import { copyFor, localizeMessage } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { PageHeader } from "@/components/dashboard/page-header";
import { Target } from "lucide-react";
export const dynamic = "force-dynamic";
export default async function GoalsPage() {
  const [result, zone, localeValue] = await Promise.all([goals.get(), localTimeZone(), getLocale()]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  return <main className="mx-auto max-w-5xl space-y-7 px-4 py-6 sm:px-6 sm:py-8">
    <PageHeader eyebrow={t("Personal tracking")} title={t("Personal goals")} description={t("Your tracking targets · {zone}", { zone })} />
    <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-secondary/45 p-4 text-sm text-secondary-foreground">
      <Target aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
      <p>{t("Targets are personal tracking settings, not intake recommendations. Leave any target blank to disable it. Nutrition targets are independent.")}</p>
    </div>
    {result.ok ? <GoalsForm initial={result.value} /> : <Card className="rounded-2xl border-destructive/30"><CardContent role="alert" className="p-5 text-sm text-destructive">{localizeMessage(locale, result.error.message)}</CardContent></Card>}
  </main>;
}
