import { describe, expect, it } from "vitest";
import { consumeOAuthState, createSignedState, decryptToken, encryptToken, verifySignedState } from "./crypto";

const testKey = Buffer.alloc(32, 7);
const binding = { ownerId: "owner-test-id", sessionId: "session-test-id" };

describe("Strava token encryption and OAuth state", () => {
  it("encrypts tokens with authenticated encryption and round-trips", () => {
    const sealed = encryptToken("fake-access-token", testKey);
    expect(sealed).not.toContain("fake-access-token");
    expect(decryptToken(sealed, testKey)).toBe("fake-access-token");
    expect(() => decryptToken(sealed, Buffer.alloc(32, 8))).toThrow();
  });

  it("verifies short-lived signed state and rejects tampering and expiry", () => {
    const issued = 1_800_000_000_000;
    const state = createSignedState(testKey, binding, issued);
    expect(verifySignedState(state, testKey, binding, issued + 1_000)).toBe(true);
    expect(verifySignedState(state, testKey, binding, issued + 300_001)).toBe(false);
    expect(verifySignedState(`${state}x`, testKey, binding, issued + 1_000)).toBe(false);
    expect(verifySignedState(state, Buffer.alloc(32, 3), binding, issued + 1_000)).toBe(false);
    expect(verifySignedState(state, testKey, { ...binding, sessionId: "another-session" }, issued + 1_000)).toBe(false);
    expect(consumeOAuthState(state, state, testKey, binding, issued + 1_000)).toBe(true);
    // The callback clears its HttpOnly cookie; without it, a replay is rejected.
    expect(consumeOAuthState(null, state, testKey, binding, issued + 2_000)).toBe(false);
  });
});
