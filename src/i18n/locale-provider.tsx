"use client";

import { LocaleContext } from "./copy";
import type { Locale } from "./shared";

export function LocaleProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}
