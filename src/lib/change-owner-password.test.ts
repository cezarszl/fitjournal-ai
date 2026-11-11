import { beforeEach, describe, expect, it, vi } from "vitest";

const passwordMocks = vi.hoisted(() => ({
  hashOwnerPassword: vi.fn(async () => "new-argon2-hash"),
  verifyOwnerPassword: vi.fn(),
}));
vi.mock("@/lib/password-core", () => ({
  hashOwnerPassword: passwordMocks.hashOwnerPassword,
  verifyOwnerPassword: passwordMocks.verifyOwnerPassword,
  ownerPasswordPolicy: { minLength: 12, maxLength: 128, argon2id: { algorithm: 2 } },
}));

import { changeOwnerPassword, OwnerPasswordChangeError, verifyOwnerCurrentPassword } from "../../prisma/change-owner-password-core";

function mockDatabase({ owners = [{ id: "auth-owner" }], credentials = [{ id: "credential-row", password: "old-argon2-hash" }], updatedCount = 1 } = {}) {
  const tx = {
    $queryRaw: vi.fn(),
    authUser: { findMany: vi.fn().mockResolvedValue(owners) },
    authAccount: {
      findMany: vi.fn().mockResolvedValue(credentials),
      updateMany: vi.fn().mockResolvedValue({ count: updatedCount }),
    },
    authSession: { deleteMany: vi.fn().mockResolvedValue({ count: 3 }) },
  };
  const db = {
    ...tx,
    $transaction: vi.fn(async (work: (transaction: typeof tx) => Promise<unknown>) => work(tx)),
  };
  return { db, tx };
}

describe("owner password change", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    passwordMocks.hashOwnerPassword.mockResolvedValue("new-argon2-hash");
    passwordMocks.verifyOwnerPassword.mockResolvedValue(false);
  });

  it("updates only the credential and revokes sessions in the same transaction", async () => {
    passwordMocks.verifyOwnerPassword.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { db, tx } = mockDatabase();
    await expect(changeOwnerPassword(db as never, { currentPassword: "current-password", newPassword: "a-different-long-password" }))
      .resolves.toEqual({ sessionsRevoked: 3 });
    expect(tx.authAccount.updateMany).toHaveBeenCalledWith({
      where: { id: "credential-row", userId: "auth-owner", providerId: "credential", password: "old-argon2-hash" },
      data: { password: "new-argon2-hash" },
    });
    expect(tx.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: "auth-owner" } });
    expect(db.$transaction).toHaveBeenCalledOnce();
  });

  it("rejects an incorrect current password without hashing, updating, or revoking", async () => {
    passwordMocks.verifyOwnerPassword.mockResolvedValueOnce(false);
    const { db, tx } = mockDatabase();
    await expect(changeOwnerPassword(db as never, { currentPassword: "wrong", newPassword: "a-different-long-password" }))
      .rejects.toThrow("Current password is incorrect.");
    expect(passwordMocks.hashOwnerPassword).not.toHaveBeenCalled();
    expect(tx.authAccount.updateMany).not.toHaveBeenCalled();
    expect(tx.authSession.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses missing owners and ambiguous credentials before writes", async () => {
    const missing = mockDatabase({ owners: [] });
    await expect(changeOwnerPassword(missing.db as never, { currentPassword: "current", newPassword: "a-different-long-password" }))
      .rejects.toThrow("Owner account was not found.");

    const ambiguous = mockDatabase({ credentials: [
      { id: "credential-a", password: "hash-a" }, { id: "credential-b", password: "hash-b" },
    ] });
    await expect(changeOwnerPassword(ambiguous.db as never, { currentPassword: "current", newPassword: "a-different-long-password" }))
      .rejects.toThrow(OwnerPasswordChangeError);
    expect(ambiguous.tx.authAccount.updateMany).not.toHaveBeenCalled();
    expect(ambiguous.tx.authSession.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects concurrent credential changes and preserves sessions on transaction failure", async () => {
    passwordMocks.verifyOwnerPassword.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const { db, tx } = mockDatabase({ updatedCount: 0 });
    await expect(changeOwnerPassword(db as never, { currentPassword: "current-password", newPassword: "a-different-long-password" }))
      .rejects.toThrow("The credential changed concurrently; restart the password change.");
    expect(tx.authSession.deleteMany).not.toHaveBeenCalled();
  });

  it("checks the current password during the preflight before requesting a replacement", async () => {
    passwordMocks.verifyOwnerPassword.mockResolvedValueOnce(false);
    const { db } = mockDatabase();
    await expect(verifyOwnerCurrentPassword(db as never, "wrong-current"))
      .rejects.toThrow("Current password is incorrect.");
  });
});
