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

  it("uses only the canonical production callback and issues a session-bound state cookie", async () => {
    const request = new NextRequest("https://fitjournal-ai.vercel.app/api/strava/connect", { method: "POST", headers: { origin: "https://fitjournal-ai.vercel.app", host: "fitjournal-ai.vercel.app" } });
    const response = await POST(request);
    expect(response.status).toBe(303);
    const location = new URL(response.headers.get("location")!);
    expect(location.searchParams.get("redirect_uri")).toBe("https://fitjournal-ai.vercel.app/api/strava/callback");
    expect(location.searchParams.get("scope")).toBe("activity:read");
    expect(mocks.issueOAuthState).toHaveBeenCalledWith(expect.anything(), expect.any(Buffer), { ownerId: ownerSession.owner.id, sessionId: ownerSession.sessionId });
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("Secure");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
