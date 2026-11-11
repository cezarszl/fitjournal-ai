import { describe, expect, it, vi } from "vitest";
import { consumeOAuthStateOnce, issueOAuthState } from "./oauth-state";

describe("persisted Strava OAuth state", () => {
  it("expires and atomically consumes a valid owner/session-bound state once", async () => {
    let pendingIdentifier: string | null = null;
    const authVerification = {
      deleteMany: vi.fn(async ({ where }: { where: { identifier?: { startsWith?: string } | string; expiresAt?: { lte?: Date; gt?: Date } } }) => {
        if (where.identifier && typeof where.identifier === "object" && where.identifier.startsWith) return { count: 0 };
        if (where.identifier === pendingIdentifier && where.expiresAt?.gt) {
          pendingIdentifier = null;
          return { count: 1 };
        }
        return { count: 0 };
      }),
      create: vi.fn(async ({ data }: { data: { identifier: string } }) => { pendingIdentifier = data.identifier; return data; }),
    };
    const db = {
      authVerification,
      $transaction: async <T>(operation: (transaction: { authVerification: typeof authVerification }) => Promise<T>) => operation({ authVerification }),
    } as never;
    const secret = Buffer.alloc(32, 3);
    const binding = { ownerId: "owner", sessionId: "session" };
    const now = 1_800_000_000_000;

    const state = await issueOAuthState(db, secret, binding, now);
    expect(authVerification.create).toHaveBeenCalledOnce();
    expect(await consumeOAuthStateOnce(db, state, state, secret, binding, now + 1_000)).toBe(true);
    expect(await consumeOAuthStateOnce(db, state, state, secret, binding, now + 2_000)).toBe(false);
    expect(await consumeOAuthStateOnce(db, state, state, secret, { ...binding, sessionId: "other" }, now + 2_000)).toBe(false);
    expect(await consumeOAuthStateOnce(db, state, state, secret, binding, now + 6 * 60_000)).toBe(false);
  });
});
