import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { consumeOAuthState, createSignedState } from "@/features/strava/crypto";

const mocks = vi.hoisted(() => ({
  getAuthenticatedOwnerSession: vi.fn(),
  consumeOAuthStateOnce: vi.fn(),
  pendingStates: new Set<string>(),
  exchangeAuthorizationCode: vi.fn(),
  saveAuthorization: vi.fn(),
}));
vi.mock("@/lib/auth-owner", () => ({ getAuthenticatedOwnerSession: mocks.getAuthenticatedOwnerSession }));
vi.mock("@/features/strava/oauth-state", () => ({
  consumeOAuthStateOnce: async (_db: unknown, cookie: string | null, returned: string | null, secret: Buffer, binding: { ownerId: string; sessionId: string }) => {
    if (!consumeOAuthState(cookie, returned, secret, binding) || !cookie || !mocks.pendingStates.has(cookie)) return false;
    mocks.pendingStates.delete(cookie);
    return true;
  },
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/features/strava/http", () => ({ exchangeAuthorizationCode: mocks.exchangeAuthorizationCode }));
vi.mock("@/features/strava/server", () => ({ strava: { saveAuthorization: mocks.saveAuthorization } }));

import { GET } from "./route";

const binding = { ownerId: "owner-test-id", sessionId: "session-test-id" };
const ownerSession = { owner: { id: binding.ownerId, timeZone: "Europe/Berlin" }, authUserId: "auth-user-test", sessionId: binding.sessionId };
const key = Buffer.alloc(32, 8);

function callbackRequest(state: string, host = "fitjournal-ai.vercel.app") {
  return new NextRequest(`https://fitjournal-ai.vercel.app/api/strava/callback?code=not-a-real-code&state=${encodeURIComponent(state)}`, {
    headers: { host, cookie: `strava_oauth_state=${state}` },
  });
}

describe("Strava production callback", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STRAVA_CLIENT_ID", "test-client-id");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("STRAVA_REDIRECT_URI", "https://fitjournal-ai.vercel.app/api/strava/callback");
    vi.stubEnv("STRAVA_ENCRYPTION_KEY", key.toString("base64"));
    mocks.getAuthenticatedOwnerSession.mockResolvedValue(ownerSession);
    mocks.pendingStates.clear();
    mocks.exchangeAuthorizationCode.mockResolvedValue({
      access_token: "mock-access-token", refresh_token: "mock-refresh-token", expires_at: 1_900_000_000,
      scope: "activity:read", athlete: { id: 42 },
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts a valid production callback and clears one-time state", async () => {
    const state = createSignedState(key, binding);
    mocks.pendingStates.add(state);
    const response = await GET(callbackRequest(state));
    expect(response.headers.get("location")).toBe("https://fitjournal-ai.vercel.app/integrations/strava?connection=connected");
    expect(response.headers.get("set-cookie")).toContain("strava_oauth_state");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(response.headers.get("set-cookie")).toContain("Path=/api/strava/callback");
    expect(mocks.exchangeAuthorizationCode).toHaveBeenCalledOnce();
    expect(mocks.saveAuthorization).toHaveBeenCalledOnce();
  });

  it("rejects replay without the cleared state cookie", async () => {
    const state = createSignedState(key, binding);
    mocks.pendingStates.add(state);
    const request = new NextRequest(`https://fitjournal-ai.vercel.app/api/strava/callback?code=not-a-real-code&state=${encodeURIComponent(state)}`, { headers: { host: "fitjournal-ai.vercel.app" } });
    const response = await GET(request);
    expect(response.headers.get("location")).toContain("connection=invalid-state");
    expect(mocks.exchangeAuthorizationCode).not.toHaveBeenCalled();
  });

  it("rejects a repeated callback even if the browser replays the original cookie", async () => {
    const state = createSignedState(key, binding);
    mocks.pendingStates.add(state);
    const first = await GET(callbackRequest(state));
    const second = await GET(callbackRequest(state));
    expect(first.headers.get("location")).toContain("connection=connected");
    expect(second.headers.get("location")).toContain("connection=invalid-state");
    expect(mocks.exchangeAuthorizationCode).toHaveBeenCalledOnce();
  });

  it("rejects a state created by a different owner session", async () => {
    const state = createSignedState(key, { ownerId: binding.ownerId, sessionId: "other-session" });
    mocks.pendingStates.add(state);
    const response = await GET(callbackRequest(state));
    expect(response.headers.get("location")).toContain("connection=invalid-state");
    expect(mocks.exchangeAuthorizationCode).not.toHaveBeenCalled();
  });

  it("requires an authenticated owner even when callback parameters are valid", async () => {
    mocks.getAuthenticatedOwnerSession.mockResolvedValueOnce(null);
    const state = createSignedState(key, binding);
    mocks.pendingStates.add(state);
    const response = await GET(callbackRequest(state));
    expect(response.headers.get("location")).toContain("connection=unauthorized");
    expect(mocks.exchangeAuthorizationCode).not.toHaveBeenCalled();
  });

  it("rejects a noncanonical callback host", async () => {
    const state = createSignedState(key, binding);
    mocks.pendingStates.add(state);
    const response = await GET(callbackRequest(state, "attacker.example"));
    expect(response.headers.get("location")).toContain("https://fitjournal-ai.vercel.app/integrations/strava");
    expect(mocks.exchangeAuthorizationCode).not.toHaveBeenCalled();
  });
});
