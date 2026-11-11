import { describe, expect, it } from "vitest";
import { isSuccessfulEmailLogin } from "./login-trigger";

describe("Strava login trigger predicate", () => {
  it("schedules only after a new session on the email sign-in endpoint", () => {
    expect(isSuccessfulEmailLogin("/sign-in/email", { user: { id: "auth-owner" } })).toBe(true);
    expect(isSuccessfulEmailLogin("/sign-in/email", null)).toBe(false);
    expect(isSuccessfulEmailLogin("/sign-in/email", undefined)).toBe(false);
    expect(isSuccessfulEmailLogin("/get-session", { user: { id: "auth-owner" } })).toBe(false);
    expect(isSuccessfulEmailLogin("/sign-up/email", { user: { id: "auth-owner" } })).toBe(false);
  });
});
