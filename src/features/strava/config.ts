import "server-only";

export const STRAVA_CALLBACK = "http://localhost:3000/api/strava/callback";

export type StravaConfig = { clientId: string; clientSecret: string; redirectUri: string; encryptionKey: Buffer };

export function getStravaConfig(): StravaConfig {
  const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REDIRECT_URI, STRAVA_ENCRYPTION_KEY } = process.env;
  if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_ENCRYPTION_KEY) {
    throw new Error("Strava is not configured. Set the required server-side variables in .env.");
  }
  if (STRAVA_REDIRECT_URI !== STRAVA_CALLBACK) throw new Error("STRAVA_REDIRECT_URI must match the registered localhost callback.");
  let encryptionKey: Buffer;
  try { encryptionKey = Buffer.from(STRAVA_ENCRYPTION_KEY, "base64"); } catch { throw new Error("STRAVA_ENCRYPTION_KEY must be a 32-byte base64 value."); }
  if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== STRAVA_ENCRYPTION_KEY) throw new Error("STRAVA_ENCRYPTION_KEY must be a 32-byte base64 value.");
  return { clientId: STRAVA_CLIENT_ID, clientSecret: STRAVA_CLIENT_SECRET, redirectUri: STRAVA_REDIRECT_URI, encryptionKey };
}

export function assertLocalRequestHost(host: string | null): void {
  if (host !== "localhost:3000") throw new Error("Strava connection is available only from http://localhost:3000.");
}
