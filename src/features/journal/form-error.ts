import type { ServiceError } from "./service";
import { formatValidationIssue } from "@/i18n/validation";
import { copyText, type Locale } from "@/i18n/shared";

export function formErrorText(error: ServiceError, locale: Locale = "en"): string {
  return error.issues?.length
    ? error.issues.map((issue) => formatValidationIssue(locale, issue)).join("\n")
    : copyText(locale, "Could not save changes.");
}
