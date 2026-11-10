import { en, pl } from "./messages";

export type Locale = "pl" | "en";
export type CopyKey = keyof typeof en;
export type CopyValues = Record<string, string | number>;

export function copyFor(locale: Locale, key: CopyKey, values?: CopyValues): string {
  let value = (locale === "pl" ? pl : en)[key] ?? key;
  for (const [name, replacement] of Object.entries(values ?? {})) {
    value = value.replaceAll(`{${name}}`, String(replacement));
  }
  return value;
}

export function copyText(locale: Locale, key: string, values?: CopyValues): string {
  return copyFor(locale, key as CopyKey, values);
}

function intlLocale(locale: Locale) {
  return locale === "pl" ? "pl-PL" : "en-GB";
}

export function formatNumber(value: number | string, locale: Locale, options: Intl.NumberFormatOptions = {}) {
  const number = typeof value === "string" ? Number(value) : value;
  return new Intl.NumberFormat(intlLocale(locale), options).format(number);
}

export function formatDate(value: string | Date, locale: Locale, options: Intl.DateTimeFormatOptions = {}) {
  const date = value instanceof Date ? value : new Date(`${value}T12:00:00.000Z`);
  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: "long", ...options }).format(date);
}
