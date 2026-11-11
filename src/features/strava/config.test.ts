import { describe, expect, it } from "vitest";
import {
  assertStravaCallbackHost,
  assertStravaRequestOrigin,
  expectedStravaCallback,
  expectedStravaOrigin,
  getStravaConfig,
  STRAVA_LOCAL_CALLBACK,
  STRAVA_PRODUCTION_CALLBACK,
  STRAVA_PRODUCTION_ORIGIN,
} from "./config";

const key = Buffer.alloc(32, 4).toString("base64");

describe("environment-specific Strava OAuth configuration", () => {
  it("keeps the localhost callback for development", () => {
    expect(expectedStravaCallback({ NODE_ENV: "development" })).toBe(STRAVA_LOCAL_CALLBACK);
    expect(expectedStravaOrigin({ NODE_ENV: "development" })).toBe("http://localhost:3000");
    expect(() => assertStravaRequestOrigin("localhost:3000", "http://localhost:3000", { NODE_ENV: "development" })).not.toThrow();
    expect(() => assertStravaRequestOrigin("evil.example", "http://localhost:3000", { NODE_ENV: "development" })).toThrow();
  });

  it("accepts only the exact canonical production callback and origin", () => {
    const env = { NODE_ENV: "production", STRAVA_CLIENT_ID: "test-id", STRAVA_CLIENT_SECRET: "test-secret", STRAVA_REDIRECT_URI: STRAVA_PRODUCTION_CALLBACK, STRAVA_ENCRYPTION_KEY: key };
    expect(getStravaConfig(env).redirectUri).toBe("https://fitjournal-ai.vercel.app/api/strava/callback");
    expect(expectedStravaOrigin(env)).toBe(STRAVA_PRODUCTION_ORIGIN);
    expect(() => assertStravaRequestOrigin("fitjournal-ai.vercel.app", STRAVA_PRODUCTION_ORIGIN, env)).not.toThrow();
    expect(() => assertStravaRequestOrigin("preview.vercel.app", STRAVA_PRODUCTION_ORIGIN, env)).toThrow();
    expect(() => assertStravaCallbackHost("fitjournal-ai.vercel.app", env)).not.toThrow();
    expect(() => getStravaConfig({ ...env, STRAVA_REDIRECT_URI: "https://evil.example/api/strava/callback" })).toThrow("canonical callback");
  });
});
