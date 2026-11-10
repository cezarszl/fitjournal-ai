"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { calendarDateSchema, shiftCalendarDate } from "@/lib/dates/calendar-date";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCopy } from "@/i18n/copy";

export function DateNavigation({ date, today }: { date: string; today?: string }) {
  const t = useCopy();
  const router = useRouter();
  const previous = shiftCalendarDate(date, -1);
  const next = shiftCalendarDate(date, 1);
  return <nav aria-label={t("Journal dates")} className="flex flex-wrap items-end gap-2 sm:gap-3">
    {previous && <Link className="inline-flex min-h-11 items-center rounded-xl border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={`/journal/${previous}`}>← {t("Previous")}</Link>}
    <div className="min-w-0 flex-1 space-y-1 sm:flex-none"><Label htmlFor="journal-date">{t("Choose date")}</Label><Input className="min-h-11 w-full sm:w-44" id="journal-date" type="date" value={date} onChange={(event) => {
      if (calendarDateSchema.safeParse(event.target.value).success) router.push(`/journal/${event.target.value}`);
    }} /></div>
    {today && date !== today && <Link className="inline-flex min-h-11 items-center rounded-xl border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={`/journal/${today}`}>{t("Today")}</Link>}
    {next && <Link className="inline-flex min-h-11 items-center rounded-xl border bg-card px-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={`/journal/${next}`}>{t("Next")} →</Link>}
  </nav>;
}
