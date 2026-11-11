import "dotenv/config";

import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { changeOwnerPassword } from "../../../prisma/change-owner-password-core";
import { hashOwnerPassword, verifyOwnerPassword } from "@/lib/password-core";

describe("owner credential change in isolated database", () => {
  let db: PrismaClient;
  const fixture = randomUUID();
  const domainUserId = `password-change-${fixture}`;
  const authUserId = `auth-${fixture}`;
  const ownerKey = `test-fixture-${fixture}`;
  const oldPassword = "test-old-password-for-fixture";
  const newPassword = "test-new-password-for-fixture";
  const sessionToken = `test-session-${fixture}`;

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) });
    await db.$connect();
    await db.user.create({ data: { id: domainUserId } });
    await db.authUser.create({ data: {
      id: authUserId, name: "Isolated password test", email: `${fixture}@example.test`, emailVerified: false,
      domainUserId, singletonKey: ownerKey,
    } });
    await db.authAccount.create({ data: {
      id: `account-${fixture}`, accountId: authUserId, providerId: "credential", userId: authUserId,
      password: await hashOwnerPassword(oldPassword),
    } });
    await db.authSession.create({ data: {
      id: `session-${fixture}`, token: sessionToken, userId: authUserId, expiresAt: new Date(Date.now() + 60_000),
    } });
  });

  afterAll(async () => {
    if (db) {
      await db.authUser.deleteMany({ where: { singletonKey: ownerKey } });
      await db.user.deleteMany({ where: { id: domainUserId } });
      await db.$disconnect();
    }
  });

  it("changes only this credential and revokes its sessions while preserving the domain identity", async () => {
    const result = await changeOwnerPassword(db, { ownerKey, currentPassword: oldPassword, newPassword });
    expect(result.sessionsRevoked).toBe(1);

    const [account, owner, sessions] = await Promise.all([
      db.authAccount.findUniqueOrThrow({ where: { id: `account-${fixture}` } }),
      db.authUser.findUniqueOrThrow({ where: { id: authUserId } }),
      db.authSession.findMany({ where: { userId: authUserId } }),
    ]);
    expect(await verifyOwnerPassword(account.password!, newPassword)).toBe(true);
    expect(await verifyOwnerPassword(account.password!, oldPassword)).toBe(false);
    expect(owner.domainUserId).toBe(domainUserId);
    expect(sessions).toEqual([]);
  });
});
