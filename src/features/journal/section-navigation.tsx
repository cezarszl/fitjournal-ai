import Link from "next/link";

export function SectionNavigation({ journalDate }: { journalDate: string }) {
  return <nav aria-label="Main navigation" className="flex flex-wrap gap-2 text-sm">
    <Link href={`/journal/${journalDate}`} className="rounded-md border px-3 py-2 hover:bg-muted">Daily journal</Link>
    <Link href="/statistics" className="rounded-md border px-3 py-2 hover:bg-muted">Statistics</Link>
    <Link href="/goals" className="rounded-md border px-3 py-2 hover:bg-muted">Goals</Link>
    <Link href="/foods" className="rounded-md border px-3 py-2 hover:bg-muted">Food library</Link>
    <Link href="/integrations/strava" className="rounded-md border px-3 py-2 hover:bg-muted">Strava</Link>
  </nav>;
}
