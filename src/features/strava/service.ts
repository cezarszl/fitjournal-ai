import "server-only";
import { prisma } from "@/lib/db/prisma";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { decryptToken, encryptToken } from "./crypto";
import { fetchAthleteActivities, refreshAccessToken, type RateLimitInfo, type StravaFetch, type TokenResponse } from "./http";
import { getStravaConfig } from "./config";
import { toActivityView } from "./format";

export type ConnectionStatus = { connected: boolean; athleteId?: string; scopes?: string[]; expiresAt?: string };

export function createStravaService(db: typeof prisma, fetcher: StravaFetch = fetch) {
  const config = () => getStravaConfig();
  return {
    async status(): Promise<ConnectionStatus> {
      const row = await db.stravaConnection.findUnique({ where: { userId: LOCAL_USER_ID }, select: { athleteId: true, grantedScopes: true, accessTokenExpiresAt: true } });
      return row ? { connected: true, athleteId: row.athleteId, scopes: row.grantedScopes, expiresAt: row.accessTokenExpiresAt.toISOString() } : { connected: false };
    },
    async saveAuthorization(tokens: TokenResponse): Promise<void> {
      const c = config();
      if (!tokens.athlete?.id || !Number.isSafeInteger(tokens.athlete.id)) throw new Error("Strava did not return a valid athlete ID.");
      const scopes = tokens.scope.split(/[ ,]+/).filter(Boolean);
      if (!scopes.includes("activity:read") && !scopes.includes("activity:read_all")) throw new Error("Strava did not grant activity:read permission.");
      await db.stravaConnection.upsert({ where: { userId: LOCAL_USER_ID }, create: {
        userId: LOCAL_USER_ID, athleteId: String(tokens.athlete.id), grantedScopes: scopes,
        accessTokenEncrypted: encryptToken(tokens.access_token, c.encryptionKey), refreshTokenEncrypted: encryptToken(tokens.refresh_token, c.encryptionKey), accessTokenExpiresAt: new Date(tokens.expires_at * 1000),
      }, update: {
        athleteId: String(tokens.athlete.id), grantedScopes: scopes,
        accessTokenEncrypted: encryptToken(tokens.access_token, c.encryptionKey), refreshTokenEncrypted: encryptToken(tokens.refresh_token, c.encryptionKey), accessTokenExpiresAt: new Date(tokens.expires_at * 1000),
      } });
    },
    async disconnect(): Promise<{ disconnected: boolean; remoteRevoked: boolean }> {
      const row = await db.stravaConnection.findUnique({ where: { userId: LOCAL_USER_ID } });
      if (!row) return { disconnected: false, remoteRevoked: true };
      let remoteRevoked = false;
      try {
        const c = config(); const refreshToken = decryptToken(row.refreshTokenEncrypted, c.encryptionKey);
        const { revokeStravaToken } = await import("./http");
        await revokeStravaToken(refreshToken, c.clientId, c.clientSecret, fetcher); remoteRevoked = true;
      } catch { /* Local disconnection must still complete; never log token or provider details. */ }
      await db.stravaConnection.deleteMany({ where: { userId: LOCAL_USER_ID } });
      return { disconnected: true, remoteRevoked };
    },
    async activities(page: number): Promise<{ activities: ReturnType<typeof toActivityView>[]; rateLimit: RateLimitInfo }> {
      const c = config();
      const rows = await db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "StravaConnection" WHERE "userId" = ${LOCAL_USER_ID} FOR UPDATE`;
        const row = await tx.stravaConnection.findUnique({ where: { userId: LOCAL_USER_ID } });
        if (!row) throw new Error("Connect Strava before browsing activities.");
        const { decryptToken: decrypt } = await import("./crypto");
        const refreshToken = decrypt(row.refreshTokenEncrypted, c.encryptionKey);
        if (row.accessTokenExpiresAt.getTime() > Date.now() + 10 * 60_000) return { access: decrypt(row.accessTokenEncrypted, c.encryptionKey) };
        const rotated = await refreshAccessToken(refreshToken, c.clientId, c.clientSecret, fetcher);
        await tx.stravaConnection.update({ where: { userId: LOCAL_USER_ID }, data: {
          accessTokenEncrypted: encryptToken(rotated.access_token, c.encryptionKey),
          refreshTokenEncrypted: encryptToken(rotated.refresh_token, c.encryptionKey),
          accessTokenExpiresAt: new Date(rotated.expires_at * 1000),
          ...(rotated.scope ? { grantedScopes: rotated.scope.split(/[ ,]+/).filter(Boolean) } : {}),
        } });
        return { access: rotated.access_token };
      }, { timeout: 20_000 });
      const result = await fetchAthleteActivities(rows.access, page, fetcher);
      return { activities: result.activities.map((activity) => toActivityView(activity)), rateLimit: result.rateLimit };
    },
  };
}
