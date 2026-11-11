import "server-only";

export const STRAVA_LOCAL_CALLBACK = "http://localhost:3000/api/strava/callback";
export const STRAVA_PRODUCTION_CALLBACK = "https://fitjournal-ai.vercel.app/api/strava/callback";
export const STRAVA_LOCAL_ORIGIN = "http://localhost:3000";
export const STRAVA_PRODUCTION_ORIGIN = "https://fitjournal-ai.vercel.app";

export type StravaConfig = { clientId: string; clientSecret: string; redirectUri: string; origin: string; encryptionKey: Buffer };
export type StravaEnvironment = Record<string, string | undefined>;

export function expectedStravaCallback(env: StravaEnvironment = process.env): string {
  return env.NODE_ENV === "production" ? STRAVA_PRODUCTION_CALLBACK : STRAVA_LOCAL_CALLBACK;
}

export function expectedStravaOrigin(env: StravaEnvironment = process.env): string {
  return env.NODE_ENV === "production" ? STRAVA_PRODUCTION_ORIGIN : STRAVA_LOCAL_ORIGIN;
}

export function getStravaIntegrationUrl(env: StravaEnvironment = process.env): string {
  return `${expectedStravaOrigin(env)}/integrations/strava`;
}

export function getStravaConfig(env: StravaEnvironment = process.env): StravaConfig {
  const { STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET, STRAVA_REDIRECT_URI, STRAVA_ENCRYPTION_KEY } = env;
  if (!STRAVA_CLIENT_ID || !STRAVA_CLIENT_SECRET || !STRAVA_ENCRYPTION_KEY) {
    throw new Error("Strava is not configured. Set the required server-side variables.");
  }
  if (STRAVA_REDIRECT_URI !== expectedStravaCallback(env)) {
    throw new Error("STRAVA_REDIRECT_URI must match the canonical callback for this environment.");
  }
  let encryptionKey: Buffer;
  try { encryptionKey = Buffer.from(STRAVA_ENCRYPTION_KEY, "base64"); } catch { throw new Error("STRAVA_ENCRYPTION_KEY must be a 32-byte base64 value."); }
  if (encryptionKey.length !== 32 || encryptionKey.toString("base64") !== STRAVA_ENCRYPTION_KEY) throw new Error("STRAVA_ENCRYPTION_KEY must be a 32-byte base64 value.");
  return { clientId: STRAVA_CLIENT_ID, clientSecret: STRAVA_CLIENT_SECRET, redirectUri: STRAVA_REDIRECT_URI, origin: expectedStravaOrigin(env), encryptionKey };
}

/** Exact origin allowlist; never construct a redirect from request-provided host data. */
export function assertStravaRequestOrigin(host: string | null, origin: string | null, env: StravaEnvironment = process.env): void {
  const expected = new URL(expectedStravaOrigin(env));
  if (host !== expected.host) throw new Error("Request host is not the canonical FitJournal origin.");
  if (origin !== expected.origin) throw new Error("A same-origin Strava request is required.");
}

/** OAuth callbacks are top-level cross-site GETs and normally have no Origin header. */
export function assertStravaCallbackHost(host: string | null, env: StravaEnvironment = process.env): void {
  if (host !== new URL(expectedStravaOrigin(env)).host) throw new Error("OAuth callback host is not the canonical FitJournal origin.");
}
