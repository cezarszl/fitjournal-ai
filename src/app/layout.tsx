import type { Metadata } from "next";
import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { LocaleProvider } from "@/i18n/locale-provider";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { parseTheme, themeCookieName } from "@/i18n/theme";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = parseLocale(await getLocale());
  return { title: "FitJournal AI", description: copyFor(locale, "A personal nutrition and fitness journal.") };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [localeValue, messages, cookieStore] = await Promise.all([getLocale(), getMessages(), cookies()]);
  const locale = parseLocale(localeValue);
  const theme = parseTheme(cookieStore.get(themeCookieName)?.value);
  return (
    <html lang={locale} className={theme === "dark" ? "dark" : undefined}>
      <body><NextIntlClientProvider locale={locale} messages={messages}><LocaleProvider locale={locale}>
        {children}
      </LocaleProvider></NextIntlClientProvider></body>
    </html>
  );
}
