import type { PrismaClient } from "../src/generated/prisma/client";
import { hashOwnerPassword, ownerPasswordPolicy, verifyOwnerPassword } from "../src/lib/password-core";

export class OwnerPasswordChangeError extends Error {}

export type OwnerPasswordChangeResult = { sessionsRevoked: number };

type Credential = { id: string; password: string };

async function findOwnerCredential(db: PrismaClient, ownerKey: string): Promise<{ ownerId: string; credential: Credential }> {
  const owners = await db.authUser.findMany({ where: { singletonKey: ownerKey }, select: { id: true }, take: 2 });
  if (owners.length === 0) throw new OwnerPasswordChangeError("Owner account was not found.");
  if (owners.length !== 1) throw new OwnerPasswordChangeError("Owner account is ambiguous; no credentials were changed.");
  const ownerId = owners[0]!.id;
  const credentials = await db.authAccount.findMany({ where: { userId: ownerId, providerId: "credential" }, select: { id: true, password: true }, take: 2 });
  if (credentials.length !== 1 || !credentials[0]?.password) {
    throw new OwnerPasswordChangeError("Owner credential is missing or ambiguous; no credentials were changed.");
  }
  return { ownerId, credential: { id: credentials[0].id, password: credentials[0].password } };
}

/** Preflight the supplied password before asking the operator for its replacement. */
export async function verifyOwnerCurrentPassword(db: PrismaClient, currentPassword: string, ownerKey = "owner"): Promise<void> {
  const { credential } = await findOwnerCredential(db, ownerKey);
  if (!await verifyOwnerPassword(credential.password, currentPassword)) {
    throw new OwnerPasswordChangeError("Current password is incorrect.");
  }
}

/** Change only the credential belonging to the unique owner slot; revoke sessions atomically. */
export async function changeOwnerPassword(
  db: PrismaClient,
  input: { currentPassword: string; newPassword: string; ownerKey?: string },
): Promise<OwnerPasswordChangeResult> {
  if (input.newPassword.length < ownerPasswordPolicy.minLength || input.newPassword.length > ownerPasswordPolicy.maxLength) {
    throw new OwnerPasswordChangeError("New password must be 12–128 characters.");
  }

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "AuthUser" WHERE "singletonKey" = ${input.ownerKey ?? "owner"} FOR UPDATE`;
    const { ownerId, credential } = await findOwnerCredential(tx as unknown as PrismaClient, input.ownerKey ?? "owner");
    const oldHash = credential.password;
    if (!await verifyOwnerPassword(oldHash, input.currentPassword)) {
      throw new OwnerPasswordChangeError("Current password is incorrect.");
    }
    if (await verifyOwnerPassword(oldHash, input.newPassword)) {
      throw new OwnerPasswordChangeError("Choose a new password different from the current password.");
    }

    const newHash = await hashOwnerPassword(input.newPassword);
    const updated = await tx.authAccount.updateMany({
      where: { id: credential.id, userId: ownerId, providerId: "credential", password: oldHash },
      data: { password: newHash },
    });
    if (updated.count !== 1) throw new OwnerPasswordChangeError("The credential changed concurrently; restart the password change.");

    const revoked = await tx.authSession.deleteMany({ where: { userId: ownerId } });
    return { sessionsRevoked: revoked.count };
  }, { isolationLevel: "Serializable", timeout: 30_000 });
}
