"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import { RefreshCw } from "lucide-react";
import { useCopy } from "@/i18n/copy";
import { formatNumber, type Locale } from "@/i18n/shared";
import { Button } from "@/components/ui/button";
import { getStravaSyncStatusAction, retryStravaSyncAction } from "./sync-actions";

type SyncSummary = {
  id: string;
  status: "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL_FAILED" | "FAILED" | "RECONNECT_REQUIRED";
  importedCount: number;
  alreadyImportedCount: number;
  tombstonedCount: number;
  beforeStartCount: number;
  unsupportedCount: number;
  possibleDuplicateCount: number;
  possibleDuplicateIds: string[];
  failedCount: number;
  lastErrorCode: string | null;
  queuePublishedAt: string | null;
  retryAt: string | null;
};

const statusCopy: Record<SyncSummary["status"], string> = {
  QUEUED: "Strava sync queued", RUNNING: "Strava sync running", COMPLETED: "Strava sync completed",
  PARTIAL_FAILED: "Strava sync partially failed", FAILED: "Strava sync failed", RECONNECT_REQUIRED: "Strava needs reconnecting",
};

function isActive(status: SyncSummary["status"]) { return status === "QUEUED" || status === "RUNNING"; }

export function StravaSyncStatus({ initial }: { initial: SyncSummary | null }) {
  const [summary, setSummary] = useState(initial);
  const [busy, setBusy] = useState(false);
  const t = useCopy();
  const router = useRouter();
  const locale = useLocale() as Locale;
  const summaryId = summary?.id;
  const summaryStatus = summary?.status;

  useEffect(() => {
    if (!summaryId || !summaryStatus || !isActive(summaryStatus)) return;
    let stopped = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      polls += 1;
      try {
        const latest = await getStravaSyncStatusAction();
        if (stopped || !latest) return;
        setSummary(latest);
        if (!isActive(latest.status)) router.refresh();
      } finally {
        if (!stopped && polls < 4) timer = setTimeout(poll, 15_000);
      }
    };
    timer = setTimeout(poll, 15_000);
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [summaryId, summaryStatus, router]);

  if (!summary) return null;
  const statusLabel = statusCopy[summary.status];
  const formatCount = (n: number) => formatNumber(n, locale, { maximumFractionDigits: 0 });
  const retryLabel = summary.retryAt ? new Intl.DateTimeFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(summary.retryAt)) : null;

  async function retry() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await retryStravaSyncAction(summary!.id);
      if (result.ok) {
        const latest = await getStravaSyncStatusAction();
        if (latest) setSummary(latest);
      }
    } finally { setBusy(false); }
  }

  return <div className="border-b border-border/70 bg-muted/30 px-4 py-2 sm:px-6">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold text-foreground">{t("Automatic Strava sync")}</span>
        <span role="status" className="text-muted-foreground">{t(statusLabel as never)}</span>
        {!isActive(summary.status) && <span className="break-words text-muted-foreground">{t("Imported {count}; already imported {already}; possible duplicates {duplicates}; unsupported {unsupported}; before tracking start {beforeStart}; failed {failed}.", {
          count: formatCount(summary.importedCount), already: formatCount(summary.alreadyImportedCount),
          duplicates: formatCount(summary.possibleDuplicateCount), unsupported: formatCount(summary.unsupportedCount),
          beforeStart: formatCount(summary.beforeStartCount), failed: formatCount(summary.failedCount),
        })}</span>}
        {summary.lastErrorCode === "QUEUE_DELIVERY_FAILED" && <span role="alert" className="text-destructive">{t("Queue delivery failed. Retry the sync here or after your next login.")}</span>}
        {summary.lastErrorCode === "RATE_LIMITED" && retryLabel && <span role="status" className="text-muted-foreground">{t("Strava rate limit cooldown until {time}.", { time: retryLabel })}</span>}
        {summary.lastErrorCode === "TEMPORARY_FAILURE" && retryLabel && <span role="status" className="text-muted-foreground">{t("A temporary sync error occurred. Retry scheduled for {time}.", { time: retryLabel })}</span>}
        {summary.status === "RECONNECT_REQUIRED" && <Link className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/integrations/strava">{t("Reconnect Strava")}</Link>}
        {summary.possibleDuplicateIds.length > 0 && <span className="flex flex-wrap items-center gap-1 text-muted-foreground">
          <span>{summary.possibleDuplicateIds.slice(0, 5).join(", ")}</span>
          <Link className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/integrations/strava">{t("Review possible duplicates on Strava")}</Link>
        </span>}
      </div>
      {summary.status === "QUEUED" && (!summary.queuePublishedAt || !!summary.lastErrorCode) && <Button size="sm" variant="outline" disabled={busy} onClick={retry} className="min-h-9 shrink-0">
        <RefreshCw aria-hidden="true" className="size-3.5" />{t("Retry sync")}
      </Button>}
    </div>
  </div>;
}
