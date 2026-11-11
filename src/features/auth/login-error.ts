export type LoginErrorKind = "credentials" | "origin" | "rateLimited" | "unavailable";

export function classifyLoginError(error: unknown): LoginErrorKind {
  if (!error || typeof error !== "object") return "unavailable";
  const value = error as { status?: unknown; code?: unknown };
  if (value.status === 429 || value.code === "RATE_LIMITED") return "rateLimited";
  if (value.code === "INVALID_ORIGIN" || value.code === "MISSING_OR_NULL_ORIGIN") return "origin";
  if (typeof value.status === "number" && value.status >= 500 || value.code === "FAILED_TO_CREATE_SESSION") return "unavailable";
  return "credentials";
}
