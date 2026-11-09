import type { ServiceError } from "./service";

export function formErrorText(error: ServiceError): string {
  return error.issues?.length
    ? error.issues.map((issue) => `${issue.path || "Entry"}: ${issue.message}`).join(" · ")
    : error.message;
}
