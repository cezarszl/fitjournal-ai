export const PRODUCTION_AUTH_URL = "https://fitjournal-ai.vercel.app";

export function authConfigurationError(env: Record<string, string | undefined>): string | null {
  if (env.NODE_ENV !== "production") return null;
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    return "BETTER_AUTH_SECRET must contain at least 32 characters in production.";
  }
  if (env.BETTER_AUTH_URL !== PRODUCTION_AUTH_URL) {
    return "BETTER_AUTH_URL must be the canonical production origin.";
  }
  return null;
}
