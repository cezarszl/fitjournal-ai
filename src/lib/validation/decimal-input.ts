import type { Locale } from "@/i18n/shared";

/** Normalize a user-entered decimal separator without changing stored precision. */
export function normalizeDecimalInput(value: string, locale: Locale): string {
  const trimmed = value.trim();
  if (locale !== "de" && locale !== "pl") return trimmed;
  if (trimmed.includes(",") && !trimmed.includes(".")) return trimmed.replace(",", ".");
  return trimmed;
}
