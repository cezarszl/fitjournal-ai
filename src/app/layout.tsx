import type { Metadata } from "next";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { LocaleSwitcher } from "@/i18n/locale-switcher";
import { LocaleProvider } from "@/i18n/locale-provider";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = parseLocale(await getLocale());
  return { title: "FitJournal AI", description: copyFor(locale, "A personal nutrition and fitness journal.") };
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = parseLocale(await getLocale());
  const messages = await getMessages();
  return (
    <html lang={locale}>
      <body><NextIntlClientProvider locale={locale} messages={messages}><LocaleProvider locale={locale}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pt-3 sm:px-6">
          <Link href="/" aria-label="FitJournal AI" className="text-sm font-semibold tracking-wide">FITJOURNAL AI</Link>
          <LocaleSwitcher />
        </div>
        {children}
      </LocaleProvider></NextIntlClientProvider></body>
    </html>
  );
}
