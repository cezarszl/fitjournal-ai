import { beforeEach, describe, expect, it, vi } from "vitest";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { createStravaService } from "./service";
import { decryptToken, encryptToken } from "./crypto";
import type { StravaFetch } from "./http";

const key = Buffer.alloc(32, 19);
const row = {
  id: "fake-connection", userId: LOCAL_USER_ID, athleteId: "123", grantedScopes: ["activity:read"],
  accessTokenEncrypted: encryptToken("fake-old-access", key), refreshTokenEncrypted: encryptToken("fake-old-refresh", key),
  accessTokenExpiresAt: new Date(0), createdAt: new Date(0), updatedAt: new Date(0),
};

beforeEach(() => {
  process.env.STRAVA_CLIENT_ID = "fake-client-id";
  process.env.STRAVA_CLIENT_SECRET = "fake-client-secret";
  process.env.STRAVA_REDIRECT_URI = "http://localhost:3000/api/strava/callback";
  process.env.STRAVA_ENCRYPTION_KEY = key.toString("base64");
});

describe("user-scoped Strava service", () => {
  it("persists only encrypted OAuth credentials scoped to the local user", async () => {
    const upsert = vi.fn(async (...args: unknown[]) => { void args; return {}; });
    const db = { stravaConnection: { upsert } } as never;
    const service = createStravaService(db);
    await service.saveAuthorization({ access_token: "fake-access", refresh_token: "fake-refresh", expires_at: 1_900_000_000, scope: "read,activity:read", athlete: { id: 123 } });
    const args = upsert.mock.calls[0]?.[0] as { where: { userId: string }; create: { userId: string; accessTokenEncrypted: string; refreshTokenEncrypted: string } };
    expect(args.where.userId).toBe(LOCAL_USER_ID); expect(args.create.userId).toBe(LOCAL_USER_ID);
    expect(args.create.accessTokenEncrypted).not.toContain("fake-access");
    expect(decryptToken(args.create.accessTokenEncrypted, key)).toBe("fake-access");
  });

  it("rejects authorization that did not grant readable activity scope", async () => {
    const upsert = vi.fn(async (...args: unknown[]) => { void args; return {}; });
    const service = createStravaService({ stravaConnection: { upsert } } as never);
    await expect(service.saveAuthorization({ access_token: "fake", refresh_token: "fake", expires_at: 1_900_000_000, scope: "read", athlete: { id: 123 } })).rejects.toThrow("activity:read");
    expect(upsert).not.toHaveBeenCalled();
  });

  it("serializes refresh, persists the rotated refresh token and only reads activity data", async () => {
    const update = vi.fn(async (...args: unknown[]) => { void args; return {}; }); const rawLock = vi.fn(async (...query: unknown[]) => { void query; return []; });
    const tx = {
      $queryRaw: rawLock,
      stravaConnection: { findUnique: vi.fn(async () => row), update },
    };
    const db = {
      $transaction: async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx),
      stravaConnection: { findUnique: vi.fn(async () => row) },
      activity: { findMany: vi.fn(async () => []) },
    } as never;
    const fetcher: StravaFetch = vi.fn(async (input, init) => {
      const url = String(input);
      if (url === "https://www.strava.com/oauth/token") {
        expect((init?.body as URLSearchParams).get("refresh_token")).toBe("fake-old-refresh");
        return new Response(JSON.stringify({ access_token: "fake-new-access", refresh_token: "fake-new-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600 }), { status: 200 });
      }
      expect(url).toContain("per_page=20");
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer fake-new-access");
      return new Response(JSON.stringify([{ id: 9, name: "Fake run", type: "Run", sport_type: "Run", distance: 2000, moving_time: 600 }]), { status: 200, headers: { "content-type": "application/json" } });
    });
    const service = createStravaService(db, fetcher);
    const result = await service.activities(1);
    expect(rawLock).toHaveBeenCalledOnce(); expect(update).toHaveBeenCalledOnce();
    const saved = update.mock.calls[0]?.[0] as { where: { userId: string }; data: { refreshTokenEncrypted: string } };
    expect(saved.where.userId).toBe(LOCAL_USER_ID); expect(decryptToken(saved.data.refreshTokenEncrypted, key)).toBe("fake-new-refresh");
    expect(result.activities[0].pace).toBe("5:00");
    expect(result.activities[0].id).toBe("9");
    // The narrow fake database has no Activity or DailyLog delegate, so discovery cannot write journal rows.
  });

  it("removes local credentials on disconnect even when remote revocation fails", async () => {
    const deleteMany = vi.fn(async () => ({ count: 1 }));
    const db = { stravaConnection: { findUnique: vi.fn(async () => row), deleteMany } } as never;
    const fetcher: StravaFetch = vi.fn(async () => new Response("{}", { status: 503 }));
    const service = createStravaService(db, fetcher);
    await expect(service.disconnect()).resolves.toEqual({ disconnected: true, remoteRevoked: false });
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: LOCAL_USER_ID } });
  });
});
