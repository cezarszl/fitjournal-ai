"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Activity, LogOut, Menu, Moon, Sun, X } from "lucide-react";
import { LocaleSwitcher } from "@/i18n/locale-switcher";
import { setThemeAction } from "@/i18n/theme-actions";
import { useCopy } from "@/i18n/copy";
import type { Theme } from "@/i18n/theme";
import { PrimaryNavigation } from "./primary-navigation";
import { authClient } from "@/lib/auth-client";

export function AppHeader({ journalHref, initialTheme }: { journalHref: string; initialTheme: Theme }) {
  const t = useCopy();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function toggleTheme() {
    if (pending) return;
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    startTransition(async () => {
      try {
        await setThemeAction(next);
        router.refresh();
      } catch {
        setTheme(theme);
        document.documentElement.classList.toggle("dark", theme === "dark");
      }
    });
  }

  function signOut() {
    if (pending) return;
    startTransition(async () => {
      await authClient.revokeSessions();
      await authClient.signOut();
      router.replace("/login");
      router.refresh();
    });
  }

  const ThemeIcon = theme === "light" ? Moon : Sun;
  return <header className="sticky top-0 z-40 border-b border-border/80 bg-background/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-background/90">
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="flex min-h-16 items-center justify-between gap-3">
        <Link href={journalHref} aria-label="FitJournal AI" className="flex shrink-0 items-center gap-2.5 rounded-md text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Activity aria-hidden="true" className="size-5" strokeWidth={2.2} /></span>
          <span className="hidden text-sm font-bold tracking-tight sm:inline">FitJournal <span className="text-primary">AI</span></span>
        </Link>
        <PrimaryNavigation journalHref={journalHref} mobileOpen={false} />
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={toggleTheme} disabled={pending} aria-label={t(theme === "light" ? "Switch to dark theme" : "Switch to light theme")} title={t(theme === "light" ? "Switch to dark theme" : "Switch to light theme")} className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
            <ThemeIcon aria-hidden="true" className="size-4" />
          </button>
          <LocaleSwitcher />
          <button type="button" onClick={signOut} disabled={pending} aria-label={t("Sign out")} title={t("Sign out")} className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
            <LogOut aria-hidden="true" className="size-4" />
          </button>
          <button type="button" className="inline-flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden" aria-label={t(mobileOpen ? "Close navigation" : "Open navigation")} aria-expanded={mobileOpen} aria-controls="mobile-primary-navigation" onClick={() => setMobileOpen((open) => !open)}>
            {mobileOpen ? <X aria-hidden="true" className="size-4" /> : <Menu aria-hidden="true" className="size-4" />}
          </button>
        </div>
      </div>
      <div id="mobile-primary-navigation" className="md:hidden">
        {mobileOpen && <PrimaryNavigation journalHref={journalHref} mobileOpen onNavigate={() => setMobileOpen(false)} />}
      </div>
    </div>
  </header>;
}
