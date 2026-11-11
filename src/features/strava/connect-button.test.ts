import { describe, expect, it, vi } from "vitest";
import { initiateStravaAuthorization } from "./connect-button";

const validAuthorizationUrl = "https://www.strava.com/oauth/authorize?client_id=test-client&response_type=code&redirect_uri=https%3A%2F%2Ffitjournal-ai.vercel.app%2Fapi%2Fstrava%2Fcallback&scope=activity%3Aread&state=signed-state";

describe("Strava OAuth browser initiation", () => {
  it("POSTs same-origin, waits for the response, then navigates top-level to Strava", async () => {
    const events: string[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      events.push("response");
      expect(input).toBe("/api/strava/connect");
      expect(init).toMatchObject({ method: "POST", credentials: "same-origin", cache: "no-store", redirect: "error" });
      return Response.json({ authorizationUrl: validAuthorizationUrl });
    });
    const navigate = vi.fn((url: string) => { events.push(`navigate:${url}`); });

    await expect(initiateStravaAuthorization(fetcher, navigate)).resolves.toBe(true);
    expect(events[0]).toBe("response");
    expect(navigate).toHaveBeenCalledWith(validAuthorizationUrl);
  });

  it.each([
    "https://attacker.example/oauth/authorize?client_id=x&response_type=code&state=x",
    "https://www.strava.com.evil.example/oauth/authorize?client_id=x&response_type=code&state=x",
    "https://www.strava.com/other?client_id=x&response_type=code&state=x",
    "http://www.strava.com/oauth/authorize?client_id=x&response_type=code&state=x",
  ])("refuses an untrusted authorization destination: %s", async (authorizationUrl) => {
    const navigate = vi.fn();
    const fetcher = vi.fn(async () => Response.json({ authorizationUrl }));
    await expect(initiateStravaAuthorization(fetcher, navigate)).resolves.toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("does not navigate after an unsuccessful same-origin request", async () => {
    const navigate = vi.fn();
    const fetcher = vi.fn(async () => Response.json({ error: "Unavailable" }, { status: 503 }));
    await expect(initiateStravaAuthorization(fetcher, navigate)).resolves.toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });
});
