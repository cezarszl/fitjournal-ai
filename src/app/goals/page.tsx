import { Card, CardContent } from "@/components/ui/card";
import { SectionNavigation } from "@/features/journal/section-navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { goals } from "@/features/goals/server";
import { GoalsForm } from "@/features/goals/goals-form";
export const dynamic = "force-dynamic";
export default async function GoalsPage() { const [result, zone] = await Promise.all([goals.get(), localTimeZone()]); return <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6"><header><p className="text-sm font-medium tracking-wide text-primary">FITJOURNAL AI</p><h1 className="mt-2 text-3xl font-semibold">Personal goals</h1><p className="mt-1 text-muted-foreground">Your tracking targets · {zone}</p></header><SectionNavigation journalDate={todayInTimeZone(zone)} /><Card><CardContent className="p-5">{result.ok ? <GoalsForm initial={result.value} /> : <p role="alert">{result.error.message}</p>}</CardContent></Card></main>; }
