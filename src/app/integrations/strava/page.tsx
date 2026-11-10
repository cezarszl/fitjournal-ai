import { strava } from "@/features/strava/server";
import { StravaBrowser } from "@/features/strava/strava-browser";
import { getLocale } from "next-intl/server";
import { copyFor, type CopyKey } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { PageHeader } from "@/components/dashboard/page-header";

export const dynamic = "force-dynamic";

const connectionMessageKeys = {
  connected: "Strava is connected. No activities have been imported into your journal.",
  "consent-denied": "Strava consent was declined.",
  "invalid-state": "The connection request expired or was already used. Start again.",
  "missing-code": "Strava did not return an authorization code.",
  "missing-scope": "The activity:read permission was not granted. Reconnect and approve it to browse activities.",
  "connection-failed": "Strava connection could not be completed. Check local configuration and try again.",
} satisfies Record<string, CopyKey>;

export default async function StravaPage({ searchParams }: { searchParams: Promise<{ connection?: string }> }) {
  const query = await searchParams;
  const [status, localeValue] = await Promise.all([strava.status(), getLocale()]);
  const locale = parseLocale(localeValue); const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const pageMessageKey = query.connection ? connectionMessageKeys[query.connection as keyof typeof connectionMessageKeys] : undefined;
  const pageMessage = pageMessageKey ? t(pageMessageKey) : undefined;
  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
    <PageHeader eyebrow={t("External activity source")} title={t("Strava activities")} description={t("Browse and explicitly import supported Strava activities into the existing journal. Importing preserves moving time, skips duplicates, and never estimates exercise calories.")} />
    {pageMessage && <p role="status" className="rounded-md border p-3 text-sm">{pageMessage}</p>}
    {status.connected ? <section className="space-y-3 rounded-lg border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{t("Connected to Strava")}</h2><p className="text-sm text-muted-foreground">{t("Athlete ID: {id}", { id: status.athleteId ?? "" })}</p></div><span className="rounded-full bg-secondary px-3 py-1 text-sm font-medium text-secondary-foreground">{t("Connected")}</span></div>
      <p className="text-sm"><span className="font-medium">{t("Granted scopes:")}</span> {status.scopes?.join(", ") || t("Unknown")}</p>
      {!status.scopes?.includes("activity:read_all") && <p className="text-sm text-muted-foreground">{t("Only activities visible under activity:read are available. Access to Only You/private activities requires requesting activity:read_all and reconnecting with that consent.")}</p>}
    </section> : <section className="space-y-3 rounded-lg border bg-card p-5">
      <h2 className="font-semibold">{t("Connect your Strava account")}</h2>
      <p className="text-sm text-muted-foreground">{t("FitJournal requests only activity:read, which covers Everyone and Followers activities. activity:read_all is required for Only You/private activities and is not requested in this sprint.")}</p>
      <form method="post" action="/api/strava/connect"><button className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground">{t("Connect Strava account")}</button></form>
      <p className="text-xs text-muted-foreground">{t("OAuth is restricted to this local app at http://localhost:3000.")}</p>
    </section>}
    <StravaBrowser connected={status.connected} />
  </main>;
}
