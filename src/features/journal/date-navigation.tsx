"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { calendarDateSchema, shiftCalendarDate } from "@/lib/dates/calendar-date";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function DateNavigation({ date }: { date: string }) {
  const router = useRouter();
  const previous = shiftCalendarDate(date, -1);
  const next = shiftCalendarDate(date, 1);
  return <nav aria-label="Journal dates" className="flex flex-wrap items-end gap-3">
    {previous && <Link className="rounded-md border px-3 py-2 text-sm hover:bg-accent" href={`/journal/${previous}`}>← Previous</Link>}
    <div className="space-y-1"><Label htmlFor="journal-date">Choose date</Label><Input id="journal-date" type="date" value={date} onChange={(event) => {
      if (calendarDateSchema.safeParse(event.target.value).success) router.push(`/journal/${event.target.value}`);
    }} /></div>
    {next && <Link className="rounded-md border px-3 py-2 text-sm hover:bg-accent" href={`/journal/${next}`}>Next →</Link>}
  </nav>;
}
