import "server-only";
import { prisma } from "@/lib/db/prisma";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { decryptToken, encryptToken } from "./crypto";
import { fetchAthleteActivities, fetchAthleteActivityWithRate, refreshAccessToken, type RateLimitInfo, type StravaFetch, type TokenResponse } from "./http";
import { getStravaConfig } from "./config";
import { toActivityView } from "./format";
import { mapStravaType } from "./import-mapping";
import { getAuthenticatedOwner } from "@/lib/auth-owner";

export type ConnectionStatus = { connected: boolean; athleteId?: string; scopes?: string[]; expiresAt?: string };

export function createStravaService(
  db: typeof prisma,
  fetcher: StravaFetch = fetch,
  resolveOwner?: () => Promise<{ id: string; timeZone: string } | null>,
) {
  const config = () => getStravaConfig();
  async function ownerId() {
    if (resolveOwner) {
      const owner = await resolveOwner();
      if (!owner) throw new Error("Unauthorized");
      return owner.id;
    }
    if (process.env.NODE_ENV !== "production" && process.env.FITJOURNAL_DEV_AUTH_BYPASS !== "false") return LOCAL_USER_ID;
    const owner = await getAuthenticatedOwner();
    if (!owner) throw new Error("Unauthorized");
    return owner.id;
  }
  async function validAccessToken() {
    const c = config();
    const userId = await ownerId();
    return db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "StravaConnection" WHERE "userId" = ${userId} FOR UPDATE`;
      const row = await tx.stravaConnection.findUnique({ where: { userId } });
      if (!row) throw new Error("Connect Strava before importing activities.");
      const refreshToken = decryptToken(row.refreshTokenEncrypted, c.encryptionKey);
      if (row.accessTokenExpiresAt.getTime() > Date.now() + 10 * 60_000) return { access: decryptToken(row.accessTokenEncrypted, c.encryptionKey), athleteId: row.athleteId };
      const rotated = await refreshAccessToken(refreshToken, c.clientId, c.clientSecret, fetcher);
      await tx.stravaConnection.update({ where: { userId }, data: {
        accessTokenEncrypted: encryptToken(rotated.access_token, c.encryptionKey), refreshTokenEncrypted: encryptToken(rotated.refresh_token, c.encryptionKey),
        accessTokenExpiresAt: new Date(rotated.expires_at * 1000), ...(rotated.scope ? { grantedScopes: rotated.scope.split(/[ ,]+/).filter(Boolean) } : {}),
      } });
      return { access: rotated.access_token, athleteId: row.athleteId };
    }, { timeout: 20_000 });
  }
  async function activityDetailWithRate(activityId: string) {
    const token = await validAccessToken();
    const result = await fetchAthleteActivityWithRate(token.access, activityId, fetcher);
    if (String(result.activity.athlete.id) !== token.athleteId) throw new Error("This activity does not belong to the connected Strava athlete.");
    return result;
  }
  return {
    async status(): Promise<ConnectionStatus> {
      const userId = await ownerId();
      const row = await db.stravaConnection.findUnique({ where: { userId }, select: { athleteId: true, grantedScopes: true, accessTokenExpiresAt: true } });
      return row ? { connected: true, athleteId: row.athleteId, scopes: row.grantedScopes, expiresAt: row.accessTokenExpiresAt.toISOString() } : { connected: false };
    },
    async saveAuthorization(tokens: TokenResponse): Promise<void> {
      const c = config();
      const userId = await ownerId();
      if (!tokens.athlete?.id || !Number.isSafeInteger(tokens.athlete.id)) throw new Error("Strava did not return a valid athlete ID.");
      const scopes = tokens.scope.split(/[ ,]+/).filter(Boolean);
      if (!scopes.includes("activity:read") && !scopes.includes("activity:read_all")) throw new Error("Strava did not grant activity:read permission.");
      await db.stravaConnection.upsert({ where: { userId }, create: {
        userId, athleteId: String(tokens.athlete.id), grantedScopes: scopes,
        accessTokenEncrypted: encryptToken(tokens.access_token, c.encryptionKey), refreshTokenEncrypted: encryptToken(tokens.refresh_token, c.encryptionKey), accessTokenExpiresAt: new Date(tokens.expires_at * 1000),
      }, update: {
        athleteId: String(tokens.athlete.id), grantedScopes: scopes,
        accessTokenEncrypted: encryptToken(tokens.access_token, c.encryptionKey), refreshTokenEncrypted: encryptToken(tokens.refresh_token, c.encryptionKey), accessTokenExpiresAt: new Date(tokens.expires_at * 1000),
      } });
    },
    async disconnect(): Promise<{ disconnected: boolean; remoteRevoked: boolean }> {
      const userId = await ownerId();
      const row = await db.stravaConnection.findUnique({ where: { userId } });
      if (!row) return { disconnected: false, remoteRevoked: true };
      let remoteRevoked = false;
      try {
        const c = config(); const refreshToken = decryptToken(row.refreshTokenEncrypted, c.encryptionKey);
        const { revokeStravaToken } = await import("./http");
        await revokeStravaToken(refreshToken, c.clientId, c.clientSecret, fetcher); remoteRevoked = true;
      } catch { /* Local disconnection must still complete; never log token or provider details. */ }
      await db.stravaConnection.deleteMany({ where: { userId } });
      return { disconnected: true, remoteRevoked };
    },
    async activities(page: number, afterEpochSeconds?: number, beforeEpochSeconds?: number): Promise<{ activities: ReturnType<typeof toActivityView>[]; rateLimit: RateLimitInfo }> {
      const token = await validAccessToken();
      const result = await fetchAthleteActivities(token.access, page, fetcher, afterEpochSeconds, beforeEpochSeconds);
      const userId = await ownerId();
      const ids = result.activities.map((activity) => String(activity.id));
      const imported = ids.length ? await db.activity.findMany({ where: { userId, externalActivityId: { in: ids } }, select: { externalActivityId: true, deletedAt: true } }) : [];
      const byId = new Map(imported.map((row) => [row.externalActivityId, row.deletedAt ? "DELETED" as const : "IMPORTED" as const]));
      return { activities: result.activities.map((activity) => {
        const supportedType = mapStravaType(activity); const status = byId.get(String(activity.id));
        return { ...toActivityView(activity), supportedType, importStatus: status ?? (supportedType ? "NEW" : "UNSUPPORTED"), possibleDuplicate: false };
      }), rateLimit: result.rateLimit };
    },
    async activityDetail(activityId: string) {
      return (await activityDetailWithRate(activityId)).activity;
    },
    activityDetailWithRate,
  };
}
