import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({ getAuthenticatedOwnerSession: vi.fn(), issueOAuthState: vi.fn(async () => "signed-test-state") }));
vi.mock("@/lib/auth-owner", () => ({ getAuthenticatedOwnerSession: mocks.getAuthenticatedOwnerSession }));
vi.mock("@/features/strava/oauth-state", () => ({ issueOAuthState: mocks.issueOAuthState }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { POST } from "./route";

const ownerSession = { owner: { id: "owner-test-id", timeZone: "Europe/Berlin" }, authUserId: "auth-user-test", sessionId: "session-test" };
const key = Buffer.alloc(32, 9).toString("base64");

describe("Strava connect endpoint", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STRAVA_CLIENT_ID", "test-client-id");
    vi.stubEnv("STRAVA_CLIENT_SECRET", "test-client-secret");
    vi.stubEnv("STRAVA_REDIRECT_URI", "https://fitjournal-ai.vercel.app/api/strava/callback");
    vi.stubEnv("STRAVA_ENCRYPTION_KEY", key);
    mocks.getAuthenticatedOwnerSession.mockResolvedValue(ownerSession);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("rejects an anonymous direct API request", async () => {
    mocks.getAuthenticatedOwnerSession.mockResolvedValueOnce(null);
    const request = new NextRequest("https://fitjournal-ai.vercel.app/api/strava/connect", { method: "POST", headers: { origin: "https://fitjournal-ai.vercel.app", host: "fitjournal-ai.vercel.app" } });
    expect((await POST(request)).status).toBe(401);
  });

  it("rejects an untrusted origin even for the owner", async () => {
    const request = new NextRequest("https://fitjournal-ai.vercel.app/api/strava/connect", { method: "POST", headers: { origin: "https://attacker.example", host: "fitjournal-ai.vercel.app" } });
    expect((await POST(request)).status).toBe(403);
  });

  it("returns a fixed production authorization URL as JSON and sets the session-bound state cookie", async () => {
    const request = new NextRequest("https://fitjournal-ai.vercel.app/api/strava/connect", { method: "POST", headers: { origin: "https://fitjournal-ai.vercel.app", host: "fitjournal-ai.vercel.app" } });
    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    const body = await response.json() as { authorizationUrl: string };
    const authorizationUrl = new URL(body.authorizationUrl);
    expect(authorizationUrl.origin).toBe("https://www.strava.com");
    expect(authorizationUrl.pathname).toBe("/oauth/authorize");
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe("https://fitjournal-ai.vercel.app/api/strava/callback");
    expect(authorizationUrl.searchParams.get("scope")).toBe("activity:read");
    expect(authorizationUrl.searchParams.get("state")).toBe("signed-test-state");
    expect(mocks.issueOAuthState).toHaveBeenCalledWith(expect.anything(), expect.any(Buffer), { ownerId: ownerSession.owner.id, sessionId: ownerSession.sessionId });
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns a local OAuth URL and non-Secure state cookie in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("STRAVA_REDIRECT_URI", "http://localhost:3000/api/strava/callback");
    const request = new NextRequest("http://localhost:3000/api/strava/connect", { method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" } });
    const response = await POST(request);
    expect(response.status).toBe(200);
    const body = await response.json() as { authorizationUrl: string };
    expect(new URL(body.authorizationUrl).searchParams.get("redirect_uri")).toBe("http://localhost:3000/api/strava/callback");
    expect(response.headers.get("set-cookie")).not.toContain("Secure");
  });
});
