import { describe, expect, it } from "vitest";
import { classifyLoginError } from "./login-error";
import { authFailureStage, safeAuthErrorCode } from "@/lib/auth-diagnostics";

describe("safe sign-in diagnostics", () => {
  it("classifies request configuration, throttling, session and credential failures", () => {
    expect(classifyLoginError({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" })).toBe("credentials");
    expect(classifyLoginError({ status: 403, code: "INVALID_ORIGIN" })).toBe("origin");
    expect(classifyLoginError({ status: 429 })).toBe("rateLimited");
    expect(classifyLoginError({ status: 401, code: "FAILED_TO_CREATE_SESSION" })).toBe("unavailable");
    expect(authFailureStage(401, "FAILED_TO_CREATE_SESSION")).toBe("session_creation_failed");
    expect(authFailureStage(403, "INVALID_ORIGIN")).toBe("request_origin_rejected");
  });

  it("accepts only safe code-shaped diagnostics, never arbitrary response text", () => {
    expect(safeAuthErrorCode({ code: "INVALID_ORIGIN", message: "private request detail" })).toBe("INVALID_ORIGIN");
    expect(safeAuthErrorCode({ message: "private request detail" })).toBeUndefined();
    expect(safeAuthErrorCode({ code: "email@example.test" })).toBeUndefined();
  });
});
