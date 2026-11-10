import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { LocaleProvider } from "@/i18n/locale-provider";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { themeCookieName, parseTheme } from "@/i18n/theme";
import { AppShell } from "@/components/layout/app-shell";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = parseLocale(await getLocale());
  return { title: "FitJournal AI", description: copyFor(locale, "A personal nutrition and fitness journal.") };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [localeValue, messages, cookieStore, timeZone] = await Promise.all([getLocale(), getMessages(), cookies(), localTimeZone()]);
  const locale = parseLocale(localeValue);
  const theme = parseTheme(cookieStore.get(themeCookieName)?.value);
  const journalHref = `/journal/${todayInTimeZone(timeZone)}`;
  return (
    <html lang={locale} className={theme === "dark" ? "dark" : undefined}>
      <body><NextIntlClientProvider locale={locale} messages={messages}><LocaleProvider locale={locale}>
        <AppShell journalHref={journalHref} theme={theme} skipLabel={copyFor(locale, "Skip to content")}>{children}</AppShell>
      </LocaleProvider></NextIntlClientProvider></body>
    </html>
  );
}
