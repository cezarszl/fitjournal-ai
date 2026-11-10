import { stravaActivitiesSchema, type StravaActivity } from "./schema";

export type TokenResponse = { access_token: string; refresh_token: string; expires_at: number; scope: string; athlete?: { id: number } };
export type StravaFetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

export async function exchangeAuthorizationCode(code: string, clientId: string, clientSecret: string, fetcher: StravaFetch = fetch): Promise<TokenResponse> {
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, grant_type: "authorization_code" });
  const response = await fetcher("https://www.strava.com/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error("Strava authorization could not be completed. Check consent and application configuration.");
  const raw: unknown = await response.json();
  if (!raw || typeof raw !== "object") throw new Error("Strava returned an invalid token response.");
  const data = raw as Record<string, unknown>;
  if (typeof data.access_token !== "string" || typeof data.refresh_token !== "string" || typeof data.expires_at !== "number" || typeof data.scope !== "string") throw new Error("Strava returned an incomplete token response.");
  return data as TokenResponse;
}

export async function refreshAccessToken(refreshToken: string, clientId: string, clientSecret: string, fetcher: StravaFetch = fetch): Promise<TokenResponse> {
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" });
  const response = await fetcher("https://www.strava.com/oauth/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body, signal: AbortSignal.timeout(15_000) });
  if (response.status === 401 || response.status === 403) throw new Error("Strava authorization was revoked. Disconnect and connect the account again.");
  if (!response.ok) throw new Error("Strava token refresh failed. Please try again later.");
  const raw: unknown = await response.json();
  if (!raw || typeof raw !== "object") throw new Error("Strava returned an invalid refresh response.");
  const data = raw as Record<string, unknown>;
  if (typeof data.access_token !== "string" || typeof data.refresh_token !== "string" || typeof data.expires_at !== "number") throw new Error("Strava returned an incomplete refresh response.");
  return data as TokenResponse;
}

export type RateLimitInfo = { cooldownUntil: string | null; isLimited: boolean };
function cooldownFromHeaders(headers: Headers, now = new Date()): RateLimitInfo {
  const limited = headers.get("x-readratelimit-limit"); const usage = headers.get("x-readratelimit-usage");
  const limits = limited?.split(",").map(Number); const counts = usage?.split(",").map(Number);
  const shortExhausted = !!limits?.[0] && !!counts?.[0] && counts[0] >= limits[0];
  const dailyExhausted = !!limits?.[1] && !!counts?.[1] && counts[1] >= limits[1];
  const retryAfter = Number(headers.get("retry-after"));
  if (!shortExhausted && !dailyExhausted && !(retryAfter > 0)) return { cooldownUntil: null, isLimited: false };
  const until = new Date(now);
  if (retryAfter > 0) until.setTime(now.getTime() + retryAfter * 1000);
  else if (dailyExhausted) { until.setUTCHours(24, 0, 0, 0); }
  else { until.setUTCMinutes(Math.floor(until.getUTCMinutes() / 15) * 15 + 15, 0, 0); }
  return { cooldownUntil: until.toISOString(), isLimited: true };
}

export class StravaApiError extends Error {
  constructor(message: string, readonly status: number, readonly rateLimit: RateLimitInfo) { super(message); this.name = "StravaApiError"; }
}

export async function fetchAthleteActivities(accessToken: string, page: number, fetcher: StravaFetch = fetch): Promise<{ activities: StravaActivity[]; rateLimit: RateLimitInfo }> {
  const url = new URL("https://www.strava.com/api/v3/athlete/activities");
  url.searchParams.set("page", String(page)); url.searchParams.set("per_page", "20");
  let response: Response;
  try { response = await fetcher(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) }); }
  catch { throw new StravaApiError("Could not reach Strava. Check your connection and try again.", 0, { cooldownUntil: null, isLimited: false }); }
  const rateLimit = cooldownFromHeaders(response.headers);
  if (!response.ok) {
    const message = response.status === 401 ? "Strava authorization expired or was revoked. Reconnect the account." :
      response.status === 403 ? "Strava denied access. Confirm the activity:read permission." :
      response.status === 429 ? "Strava rate limit reached. Wait for the displayed cooldown before refreshing." : "Strava could not return activities. Try again later.";
    let cooldownUntil = rateLimit.cooldownUntil;
    if (response.status === 429 && !cooldownUntil) {
      const fallback = new Date();
      fallback.setUTCMinutes(Math.floor(fallback.getUTCMinutes() / 15) * 15 + 15, 0, 0);
      cooldownUntil = fallback.toISOString();
    }
    throw new StravaApiError(message, response.status, { ...rateLimit, cooldownUntil, isLimited: response.status === 429 || rateLimit.isLimited });
  }
  const raw: unknown = await response.json(); const parsed = stravaActivitiesSchema.safeParse(raw);
  if (!parsed.success) throw new StravaApiError("Strava returned activity data in an unexpected format.", 502, { cooldownUntil: null, isLimited: false });
  return { activities: parsed.data, rateLimit };
}

export async function revokeStravaToken(refreshToken: string, clientId: string, clientSecret: string, fetcher: StravaFetch = fetch): Promise<void> {
  const response = await fetcher("https://www.strava.com/oauth/revoke", {
    method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: refreshToken, token_type_hint: "refresh_token" }), signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("Remote Strava revocation could not be confirmed.");
}
