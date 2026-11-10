import { describe, expect, it, vi } from "vitest";
import { exchangeAuthorizationCode, fetchAthleteActivities, refreshAccessToken, StravaApiError } from "./http";

function response(body: unknown, status = 200, headers?: HeadersInit) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

describe("Strava HTTP boundary", () => {
  it("exchanges codes and accepts the granted read scope without exposing configuration", async () => {
    const fetcher = vi.fn(async (_input, init) => {
      expect(init?.method).toBe("POST");
      const body = init?.body as URLSearchParams;
      expect(body.get("grant_type")).toBe("authorization_code");
      return response({ access_token: "fake-access", refresh_token: "fake-refresh", expires_at: 1_900_000_000, scope: "read,activity:read", athlete: { id: 12345 } });
    });
    const tokens = await exchangeAuthorizationCode("fake-code", "fake-id", "fake-secret", fetcher);
    expect(tokens.athlete?.id).toBe(12345);
    expect(tokens.scope).toContain("activity:read");
  });

  it("returns rotated refresh tokens from the refresh endpoint", async () => {
    const fetcher = vi.fn(async () => response({ access_token: "new-access", refresh_token: "new-refresh", expires_at: 1_900_000_100 }));
    const result = await refreshAccessToken("old-refresh", "id", "secret", fetcher);
    expect(result.refresh_token).toBe("new-refresh");
  });

  it("validates activity responses and converts 429 into cooldown feedback", async () => {
    const limited = vi.fn(async () => response({ message: "rate limited" }, 429, {
      "x-readratelimit-limit": "100,1000", "x-readratelimit-usage": "100,120", "retry-after": "90",
    }));
    await expect(fetchAthleteActivities("fake-token", 1, limited)).rejects.toMatchObject({ name: "StravaApiError", status: 429 });
    try { await fetchAthleteActivities("fake-token", 1, limited); } catch (error) {
      expect((error as StravaApiError).rateLimit.isLimited).toBe(true);
      expect((error as StravaApiError).rateLimit.cooldownUntil).not.toBeNull();
    }
    const malformed = vi.fn(async () => response([{ id: "not-an-id" }]));
    await expect(fetchAthleteActivities("fake-token", 1, malformed)).rejects.toMatchObject({ status: 502 });
  });

  it("handles authorization errors and missing activity fields", async () => {
    const empty = vi.fn(async () => response([{ id: 4, name: "Older record", distance: null, moving_time: null }]));
    const result = await fetchAthleteActivities("fake-token", 2, empty);
    expect(result.activities[0].id).toBe(4);
    const unauthorized = vi.fn(async () => response({}, 401));
    await expect(fetchAthleteActivities("fake-token", 1, unauthorized)).rejects.toMatchObject({ status: 401 });
  });
});
