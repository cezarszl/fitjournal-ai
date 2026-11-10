"use client";

import Link from "next/link";
import { useCopy } from "@/i18n/copy";

export function SectionNavigation({ journalDate }: { journalDate: string }) {
  const t = useCopy();
  return <nav aria-label={t("Main navigation")} className="flex flex-wrap gap-2 text-sm">
    <Link href={`/journal/${journalDate}`} className="rounded-md border px-3 py-2 hover:bg-muted">{t("Daily journal")}</Link>
    <Link href="/statistics" className="rounded-md border px-3 py-2 hover:bg-muted">{t("Statistics")}</Link>
    <Link href="/goals" className="rounded-md border px-3 py-2 hover:bg-muted">{t("Goals")}</Link>
    <Link href="/foods" className="rounded-md border px-3 py-2 hover:bg-muted">{t("Food library")}</Link>
    <Link href="/integrations/strava" className="rounded-md border px-3 py-2 hover:bg-muted">{t("Strava")}</Link>
  </nav>;
}
