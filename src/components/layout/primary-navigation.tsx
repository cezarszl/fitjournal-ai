"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, BookOpen, Target, Utensils } from "lucide-react";
import { useCopy } from "@/i18n/copy";

const items = [
  { label: "Daily journal", icon: BookOpen, href: (journalHref: string) => journalHref, active: (path: string) => path.startsWith("/journal") },
  { label: "Statistics", icon: BarChart3, href: () => "/statistics", active: (path: string) => path.startsWith("/statistics") },
  { label: "Goals", icon: Target, href: () => "/goals", active: (path: string) => path.startsWith("/goals") },
  { label: "Food library", icon: Utensils, href: () => "/foods", active: (path: string) => path.startsWith("/foods") },
  { label: "Strava", icon: Activity, href: () => "/integrations/strava", active: (path: string) => path.startsWith("/integrations/strava") },
] as const;

export function PrimaryNavigation({ journalHref, onNavigate, mobileOpen }: {
  journalHref: string;
  onNavigate?: () => void;
  mobileOpen: boolean;
}) {
  const pathname = usePathname();
  const t = useCopy();
  return <nav aria-label={t("Main navigation")} className={mobileOpen ? "flex flex-col gap-1 border-t border-border py-3 md:flex-row md:border-0 md:py-0" : "hidden md:flex md:items-center md:gap-1"}>
    {items.map(({ label, icon: Icon, href }) => {
      const current = items.find((item) => item.label === label)?.active(pathname ?? "") ?? false;
      return <Link key={label} href={href(journalHref)} onClick={onNavigate} aria-current={current ? "page" : undefined} className={`flex min-h-10 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${current ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
        <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.8} />
        <span>{t(label)}</span>
      </Link>;
    })}
  </nav>;
}
