import type { ZodIssue } from "zod";

/** Safe, locale-independent validation data sent from server actions to forms. */
export type ValidationIssue = {
  path: string;
  code?: string;
  params?: Record<string, string | number | boolean>;
  /** Legacy payload support only. New issues must use code/params. */
  message?: string;
};

const knownLegacyCodes: Record<string, string> = {
  "Use a decimal string with up to 2 decimal places": "decimal_precision_2",
  "Use a decimal string with up to 3 decimal places": "decimal_precision_3",
  "Must be greater than zero": "positive",
  "Value must be greater than zero": "positive",
  "The time must be in HH:mm format": "invalid_time",
  "Use YYYY-MM-DD for mentioned date": "invalid_date",
  "Enter a real YYYY-MM-DD date": "invalid_date",
};

export function serializeZodIssues(issues: readonly ZodIssue[], prefix = ""): ValidationIssue[] {
  return issues.map((issue) => {
    const path = [prefix, ...issue.path.map(String)].filter(Boolean).join(".");
    const params: Record<string, string | number | boolean> = {};
    const details = issue as ZodIssue & { minimum?: number | bigint; maximum?: number | bigint; format?: string; expected?: string; input?: unknown; origin?: string; params?: Record<string, unknown> };
    if (details.minimum !== undefined) params.minimum = Number(details.minimum);
    if (details.maximum !== undefined) params.maximum = Number(details.maximum);
    if (details.format) params.format = details.format;
    if (details.expected) params.expected = details.expected;
    if (details.origin) params.origin = details.origin;
    const semanticCode = typeof details.params?.validationCode === "string" ? details.params.validationCode : undefined;
    let code = semanticCode ?? knownLegacyCodes[issue.message];
    if (!code && /(?:^|\.)(?:date|mentionedDate)$/.test(path)) code = "invalid_date";
    if (!code && /(?:^|\.)(?:time|startTime|eatenAt|startedAt)$/.test(path)) code = "invalid_time";
    if (!code && /(?:^|\.)(?:email)$/.test(path)) code = "invalid_email";
    if (!code && issue.code === "too_small" && path.endsWith(".name") && Number(details.minimum) === 1) code = "required";
    if (!code) {
      switch (issue.code) {
        case "invalid_type": code = details.input === undefined ? "required" : "invalid_type"; break;
        case "too_small": code = details.origin === "string" ? "min_length" : "minimum"; break;
        case "too_big": code = details.origin === "string" ? "max_length" : "maximum"; break;
        case "invalid_format": code = details.format === "email" ? "invalid_email" : details.format === "regex" ? "invalid_format" : "invalid_format"; break;
        case "unrecognized_keys": code = "invalid_selection"; break;
        default: code = "invalid_value";
      }
    }
    if (code.startsWith("decimal_precision_")) params.precision = Number(code.slice("decimal_precision_".length));
    return { path, code, ...(Object.keys(params).length ? { params } : {}) };
  });
}
