import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";
import type { Locale } from "./shared";

export const locales = ["pl", "en"] as const satisfies readonly Locale[];
export const localeCookieName = "FITJOURNAL_LOCALE";

export function parseLocale(value?: string): Locale {
  return value === "en" ? "en" : "pl";
}

export default getRequestConfig(async () => {
  const locale = parseLocale((await cookies()).get(localeCookieName)?.value);
  return { locale, messages: {} };
});
