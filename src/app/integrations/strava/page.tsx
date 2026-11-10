import { SectionNavigation } from "@/features/journal/section-navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { strava } from "@/features/strava/server";
import { StravaBrowser } from "@/features/strava/strava-browser";

export const dynamic = "force-dynamic";

const connectionMessages: Record<string, string> = {
  connected: "Strava is connected. No activities have been imported into your journal.",
  "consent-denied": "Strava consent was declined.",
  "invalid-state": "The connection request expired or was already used. Start again.",
  "missing-code": "Strava did not return an authorization code.",
  "missing-scope": "The activity:read permission was not granted. Reconnect and approve it to browse activities.",
  "connection-failed": "Strava connection could not be completed. Check local configuration and try again.",
};

export default async function StravaPage({ searchParams }: { searchParams: Promise<{ connection?: string }> }) {
  const query = await searchParams;
  const currentDate = todayInTimeZone(await localTimeZone());
  const status = await strava.status();
  const pageMessage = query.connection ? connectionMessages[query.connection] : undefined;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <header className="space-y-4"><SectionNavigation journalDate={currentDate} /><div>
      <p className="text-sm font-medium text-orange-600 dark:text-orange-400">External activity source</p>
      <h1 className="mt-1 text-3xl font-bold tracking-tight">Strava activities</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Browse and explicitly import supported Strava activities into the existing journal. Importing preserves moving time, skips duplicates, and never estimates exercise calories.</p>
    </div></header>
    {pageMessage && <p role="status" className="rounded-md border p-3 text-sm">{pageMessage}</p>}
    {status.connected ? <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Connected to Strava</h2><p className="text-sm text-muted-foreground">Athlete ID: {status.athleteId}</p></div><span className="rounded-full bg-green-100 px-3 py-1 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">Connected</span></div>
      <p className="text-sm"><span className="font-medium">Granted scopes:</span> {status.scopes?.join(", ") || "Unknown"}</p>
      {!status.scopes?.includes("activity:read_all") && <p className="text-sm text-muted-foreground">Only activities visible under <code>activity:read</code> are available. Access to Only You/private activities requires requesting <code>activity:read_all</code> and reconnecting with that consent.</p>}
    </section> : <section className="space-y-3 rounded-lg border bg-card p-5">
      <h2 className="font-semibold">Connect your Strava account</h2>
      <p className="text-sm text-muted-foreground">FitJournal requests only <code>activity:read</code>, which covers Everyone and Followers activities. <code>activity:read_all</code> is required for Only You/private activities and is not requested in this sprint.</p>
      <form method="post" action="/api/strava/connect"><button className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">Connect Strava account</button></form>
      <p className="text-xs text-muted-foreground">OAuth is restricted to this local app at http://localhost:3000.</p>
    </section>}
    <StravaBrowser connected={status.connected} />
  </main>;
}
