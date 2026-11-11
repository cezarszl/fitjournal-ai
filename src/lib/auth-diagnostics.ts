/** Fixed diagnostic labels only; never include response messages or request fields. */
export function authFailureStage(status: number, code: string | undefined): string {
  if (status === 429) return "rate_limited";
  switch (code) {
    case "INVALID_ORIGIN":
    case "MISSING_OR_NULL_ORIGIN":
      return "request_origin_rejected";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "credentials_rejected";
    case "FAILED_TO_CREATE_SESSION":
      return "session_creation_failed";
    case "EMAIL_PASSWORD_DISABLED":
      return "auth_configuration_error";
    default:
      return status >= 500 ? "auth_server_error" : "request_rejected";
  }
}

export function safeAuthErrorCode(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || !("code" in value)) return undefined;
  const code = (value as { code?: unknown }).code;
  return typeof code === "string" && /^[A-Z0-9_]{1,64}$/.test(code) ? code : undefined;
}
