import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/app-shell";
import { getAuthenticatedOwner } from "@/lib/auth-owner";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { parseTheme, themeCookieName } from "@/i18n/theme";
import { getLocale } from "next-intl/server";
import { parseLocale } from "@/i18n/request";
import { copyFor } from "@/i18n/shared";
import { prisma } from "@/lib/db/prisma";
import { publicSyncSummary } from "@/features/strava/sync-jobs";

export default async function AuthenticatedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const owner = await getAuthenticatedOwner();
  if (!owner) redirect("/login");
  const [cookieStore, timeZone, localeValue, latestSync] = await Promise.all([
    cookies(), localTimeZone(), getLocale(),
    prisma.stravaSyncJob.findFirst({ where: { userId: owner.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const locale = parseLocale(localeValue);
  return <AppShell journalHref={`/journal/${todayInTimeZone(timeZone)}`} theme={parseTheme(cookieStore.get(themeCookieName)?.value)} skipLabel={copyFor(locale, "Skip to content")} syncStatus={latestSync ? publicSyncSummary(latestSync) : null}>{children}</AppShell>;
}
