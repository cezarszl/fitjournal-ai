import type { ReactNode } from "react";
import { AppHeader } from "./app-header";
import { StravaSyncStatus } from "@/features/strava/sync-status";
import type { publicSyncSummary } from "@/features/strava/sync-jobs";

export function AppShell({ children, journalHref, theme, skipLabel, syncStatus = null }: {
  children: ReactNode;
  journalHref: string;
  theme: "light" | "dark";
  skipLabel: string;
  syncStatus?: ReturnType<typeof publicSyncSummary> | null;
}) {
  return <div className="min-h-screen bg-background text-foreground">
    <a href="#main-content" className="sr-only z-50 rounded-md bg-card px-4 py-2 font-medium shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{skipLabel}</a>
    <AppHeader journalHref={journalHref} initialTheme={theme} />
    <StravaSyncStatus initial={syncStatus} />
    <main id="main-content">{children}</main>
  </div>;
}
