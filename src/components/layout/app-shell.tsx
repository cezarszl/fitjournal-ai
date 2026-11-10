import type { ReactNode } from "react";
import { AppHeader } from "./app-header";

export function AppShell({ children, journalHref, theme, skipLabel }: {
  children: ReactNode;
  journalHref: string;
  theme: "light" | "dark";
  skipLabel: string;
}) {
  return <div className="min-h-screen bg-background text-foreground">
    <a href="#main-content" className="sr-only z-50 rounded-md bg-card px-4 py-2 font-medium shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4">{skipLabel}</a>
    <AppHeader journalHref={journalHref} initialTheme={theme} />
    <main id="main-content">{children}</main>
  </div>;
}
