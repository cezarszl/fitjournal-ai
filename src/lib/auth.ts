import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import type { PrismaClient } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hashOwnerPassword, ownerPasswordPolicy, verifyOwnerPassword } from "@/lib/password";
import { authFailureStage, safeAuthErrorCode } from "@/lib/auth-diagnostics";

const production = process.env.NODE_ENV === "production";
const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
// Runtime handlers validate the real production secret before using Better Auth.
// A non-secret build placeholder keeps Next's static route analysis deterministic.
const secret = process.env.BETTER_AUTH_SECRET ?? (production ? "fitjournal-build-placeholder-never-used-in-production" : "fitjournal-local-development-only-secret-change-before-deploying");

function mapRateLimitEpoch(value: unknown, direction: "toDatabase" | "fromDatabase"): unknown {
  if (Array.isArray(value)) return value.map((item) => mapRateLimitEpoch(item, direction));
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (key === "lastRequest" && direction === "toDatabase" && typeof item === "number") {
      if (!Number.isSafeInteger(item)) throw new Error("Better Auth rate-limit timestamps must be safe integer milliseconds.");
      return [key, BigInt(item)];
    }
    if (key === "lastRequest" && direction === "fromDatabase" && typeof item === "bigint") return [key, Number(item)];
    return [key, mapRateLimitEpoch(item, direction)];
  }));
}

function authDatabase(database: PrismaClient) {
  // Better Auth's rate limiter works in numeric epoch milliseconds, while its
  // PostgreSQL/Prisma schema correctly stores that value as BigInt. Bridge the
  // types at this adapter boundary and leave all other Prisma operations alone.
  return database.$extends({
    query: {
      authRateLimit: {
        async $allOperations({ args, query }) {
          const result = await query(mapRateLimitEpoch(args, "toDatabase") as typeof args);
          return mapRateLimitEpoch(result, "fromDatabase");
        },
      },
    },
  });
}

export function assertAuthConfiguration(): void {
  if (production && (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32)) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters in production.");
  }
  if (production && (!process.env.BETTER_AUTH_URL || !process.env.BETTER_AUTH_URL.startsWith("https://"))) {
    throw new Error("BETTER_AUTH_URL must be the canonical HTTPS origin in production.");
  }
}

/** Translate Better Auth's known sign-in diagnostics to safe stage-only events. */
export function authDiagnosticForLog(message: string): string | null {
  if (message === "User not found") return "account_lookup_failed";
  if (message === "Password not found") return "credential_missing";
  if (message === "Invalid password") return "password_rejected";
  if (message === "Failed to create session") return "session_creation_failed";
  if (message.startsWith("Invalid origin:")) return "request_origin_rejected";
  if (message.startsWith("If it's a valid URL, please add")) return null;
  return null;
}

export function createAuth(database: PrismaClient) {
  const adapterDatabase = authDatabase(database);
  return betterAuth({
  appName: "FitJournal AI",
  baseURL,
  secret,
  trustedOrigins: production ? [baseURL] : ["http://localhost:3000", "http://127.0.0.1:3000"],
  database: prismaAdapter(adapterDatabase, { provider: "postgresql", transaction: true }),
  user: {
    modelName: "AuthUser",
    additionalFields: {
      domainUserId: { type: "string", required: true, input: false },
      singletonKey: { type: "string", required: true, input: false, defaultValue: "owner" },
    },
  },
  session: {
    modelName: "AuthSession",
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: false },
  },
  account: { modelName: "AuthAccount" },
  verification: { modelName: "AuthVerification" },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: ownerPasswordPolicy.minLength,
    maxPasswordLength: ownerPasswordPolicy.maxLength,
    autoSignIn: false,
    password: {
      hash: hashOwnerPassword,
      verify: ({ hash, password }) => verifyOwnerPassword(hash, password),
    },
  },
  // Better Auth's default messages can include request origins or error objects.
  // Emit only fixed stage labels; never forward logger arguments or request data.
  logger: {
    level: "warn",
    disableColors: true,
    log(level, message) {
      const stage = authDiagnosticForLog(message);
      if (stage) console.warn(`[auth] stage=${stage}`);
      else if (level === "error") console.error("[auth] stage=internal_error");
    },
  },
  onAPIError: {
    onError(error) {
      const value = error && typeof error === "object" ? error as { statusCode?: unknown } : {};
      const status = typeof value.statusCode === "number" ? value.statusCode : 500;
      const code = safeAuthErrorCode(error);
      console.warn(`[auth] stage=${authFailureStage(status, code)}`);
    },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    modelName: "AuthRateLimit",
    window: 60,
    max: 60,
    customRules: {
      "/sign-in/email": { window: 15 * 60, max: 5 },
      "/api/auth/sign-in/email": { window: 15 * 60, max: 5 },
    },
  },
  advanced: {
    useSecureCookies: production,
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: "lax",
      secure: production,
      path: "/",
    },
    // The Prisma relation is named `accounts`; Better Auth's AuthAccount model
    // name makes its auto-join guess `authaccounts`. Use explicit adapter reads.
  },
  });
}

export const auth = createAuth(prisma);

