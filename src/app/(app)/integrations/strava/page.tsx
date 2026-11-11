import { strava } from "@/features/strava/server";
import { StravaBrowser } from "@/features/strava/strava-browser";
import { getLocale } from "next-intl/server";
import { copyFor, type CopyKey } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { PageHeader, SectionHeader } from "@/components/dashboard/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Activity, CircleCheck, Link2, ShieldCheck } from "lucide-react";
import { getStravaImportStartDate } from "@/features/strava/import-window";
import { prisma } from "@/lib/db/prisma";
import { requireOwner } from "@/lib/auth-owner";

export const dynamic = "force-dynamic";

const connectionMessageKeys = {
  connected: "Strava is connected. No activities have been imported into your journal.",
  "consent-denied": "Strava consent was declined.",
  "invalid-state": "The connection request expired or was already used. Start again.",
  "missing-code": "Strava did not return an authorization code.",
  "missing-scope": "The activity:read permission was not granted. Reconnect and approve it to browse activities.",
  "connection-failed": "Strava connection could not be completed. Check the configured redirect and try again.",
} satisfies Record<string, CopyKey>;

export default async function StravaPage({ searchParams }: { searchParams: Promise<{ connection?: string }> }) {
  const query = await searchParams;
  const owner = await requireOwner();
  const [status, localeValue, latestSync] = await Promise.all([
    strava.status(), getLocale(),
    prisma.stravaSyncJob.findFirst({ where: { userId: owner.id }, orderBy: { createdAt: "desc" }, select: { possibleDuplicateIds: true } }),
  ]);
  const locale = parseLocale(localeValue); const t = (key: Parameters<typeof copyFor>[1], values?: Parameters<typeof copyFor>[2]) => copyFor(locale, key, values);
  const pageMessageKey = query.connection ? connectionMessageKeys[query.connection as keyof typeof connectionMessageKeys] : undefined;
  const pageMessage = pageMessageKey ? t(pageMessageKey) : undefined;
  return <main className="mx-auto max-w-6xl space-y-7 px-4 py-6 sm:px-6 sm:py-8">
    <PageHeader eyebrow={t("External activity source")} title={t("Strava activities")} description={t("Browse and explicitly import supported Strava activities into the existing journal. Importing preserves moving time, skips duplicates, and never estimates exercise calories.")} />
    {pageMessage && <p role="status" className="rounded-xl border border-primary/20 bg-secondary/50 p-3 text-sm">{pageMessage}</p>}
    {status.connected ? <Card className="rounded-2xl border-primary/20 shadow-sm"><CardContent className="space-y-4 p-4 sm:p-5">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground"><CircleCheck aria-hidden="true" className="size-5" /></span><div className="min-w-0"><h2 className="font-semibold">{t("Connected to Strava")}</h2><p className="break-all text-sm text-muted-foreground">{t("Athlete ID: {id}", { id: status.athleteId ?? "" })}</p></div></div><span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-semibold text-secondary-foreground">{t("Connected")}</span></div>
      <div className="rounded-xl border bg-background/70 p-3"><p className="text-sm"><span className="font-medium">{t("Granted scopes:")}</span> {status.scopes?.join(", ") || t("Unknown")}</p></div>
      {!status.scopes?.includes("activity:read_all") && <p className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground"><ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />{t("Only activities visible under activity:read are available. Access to Only You/private activities requires requesting activity:read_all and reconnecting with that consent.")}</p>}
    </CardContent></Card> : <Card className="rounded-2xl shadow-sm"><CardContent className="space-y-4 p-4 sm:p-5">
      <SectionHeader title={t("Connect your Strava account")} description={t("FitJournal requests only activity:read, which covers Everyone and Followers activities. activity:read_all is required for Only You/private activities and is not requested in this sprint.")} />
      <form method="post" action="/api/strava/connect"><Button className="min-h-11 w-full sm:w-auto"><Link2 aria-hidden="true" />{t("Connect Strava account")}</Button></form>
      <p className="flex items-center gap-2 text-xs text-muted-foreground"><Activity aria-hidden="true" className="size-4 shrink-0" />{t("OAuth uses the configured canonical FitJournal origin for this environment.")}</p>
    </CardContent></Card>}
    <StravaBrowser connected={status.connected} startDate={getStravaImportStartDate()} reviewDuplicateIds={latestSync?.possibleDuplicateIds.slice(0, 20) ?? []} />
  </main>;
}
