import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import type { Locale } from "./shared";

export const locales = ["pl", "en", "de"] as const satisfies readonly Locale[];
export const localeCookieName = "FITJOURNAL_LOCALE";

export function parseLocale(value?: string): Locale {
  return value === "en" || value === "de" ? value : "pl";
}

export default getRequestConfig(async () => {
  const locale = parseLocale((await cookies()).get(localeCookieName)?.value);
  return { locale, messages: {} };
});
