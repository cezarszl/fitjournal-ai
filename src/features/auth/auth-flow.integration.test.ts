import "dotenv/config";

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { createAuth } from "@/lib/auth";
import { hashOwnerPassword } from "@/lib/password-core";

describe("Better Auth owner email/password flow in isolated database", () => {
  let db: PrismaClient;
  let authInstance: ReturnType<typeof createAuth>;
  const suffix = randomUUID();
  const userId = `auth-flow-${suffix}`;
  const authUserId = `auth-identity-${suffix}`;
  const ownerKey = `test-auth-flow-${suffix}`;
  const email = `${suffix}@example.test`;
  const password = "isolated-owner-password-123";
  const origin = "http://localhost:3000";
  const testIp = `198.51.100.${(Number.parseInt(suffix.slice(0, 2), 16) % 254) + 1}`;

  async function request(path: string, options: { method?: string; body?: unknown; cookie?: string } = {}) {
    return authInstance.handler(new Request(`${origin}/api/auth${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.method === "POST" ? { origin } : {}),
        "x-forwarded-for": testIp,
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    }));
  }

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) });
    await db.$connect();
    authInstance = createAuth(db);
    await db.user.create({ data: { id: userId } });
    await db.authUser.create({ data: {
      id: authUserId, name: email, email, emailVerified: false, domainUserId: userId, singletonKey: ownerKey,
    } });
    await db.authAccount.create({ data: {
      id: `credential-${suffix}`, accountId: authUserId, providerId: "credential", userId: authUserId,
      password: await hashOwnerPassword(password),
    } });
  });

  afterAll(async () => {
    if (db) {
      await db.authUser.deleteMany({ where: { singletonKey: ownerKey } });
      await db.user.deleteMany({ where: { id: userId } });
      await db.authRateLimit.deleteMany({ where: { key: { contains: testIp } } });
      await db.$disconnect();
    }
  });

  it("finds provisioned credential mappings, rejects wrong passwords, creates/validates a session and logs out", async () => {
    const mapping = await db.authAccount.findUniqueOrThrow({ where: { id: `credential-${suffix}` } });
    expect(mapping.providerId).toBe("credential");
    expect(mapping.accountId).toBe(authUserId);
    expect(mapping.userId).toBe(authUserId);

    const rejected = await request("/sign-in/email", { method: "POST", body: { email, password: "incorrect-password" } });
    expect(rejected.status).toBe(401);
    expect((await rejected.json()).code).toBe("INVALID_EMAIL_OR_PASSWORD");

    const signedIn = await request("/sign-in/email", { method: "POST", body: { email, password } });
    expect(signedIn.status).toBe(200);
    const cookie = signedIn.headers.get("set-cookie");
    expect(cookie).toContain("better-auth.session_token=");
    expect(await db.authSession.count({ where: { userId: authUserId } })).toBe(1);

    const sessionResponse = await request("/get-session", { cookie: cookie ?? undefined });
    expect(sessionResponse.status).toBe(200);
    expect((await sessionResponse.json()).user.id).toBe(authUserId);

    const loggedOut = await request("/sign-out", { method: "POST", cookie: cookie ?? undefined });
    expect(loggedOut.status).toBe(200);
    expect(await db.authSession.count({ where: { userId: authUserId } })).toBe(0);
  });

  it("does not expose public email/password sign-up", async () => {
    const response = await request("/sign-up/email", {
      method: "POST",
      body: { name: "Untrusted signup", email: `signup-${suffix}@example.test`, password },
    });
    expect(response.ok).toBe(false);
    expect(await db.authUser.findUnique({ where: { email: `signup-${suffix}@example.test` } })).toBeNull();
  });
});
