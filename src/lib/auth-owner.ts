import "server-only";

import { headers } from "next/headers";
import type { PrismaClient } from "@/generated/prisma/client";
import { LOCAL_USER_ID } from "@/lib/db/local-user";

export type OwnerContext = { id: string; timeZone: string };
export type AuthenticatedOwnerSession = { owner: OwnerContext; authUserId: string; sessionId: string };

/** Always require a validated Better Auth session; used for sensitive OAuth flows even in dev. */
export async function getAuthenticatedOwnerSession(): Promise<AuthenticatedOwnerSession | null> {
  const [{ prisma }, authModule] = await Promise.all([import("@/lib/db/prisma"), import("@/lib/auth")]);
  if (process.env.NODE_ENV === "production") authModule.assertAuthConfiguration();
  const session = await authModule.auth.api.getSession({ headers: await headers() });
  const authUserId = session?.user?.id;
  const sessionId = session?.session?.id;
  if (!authUserId || !sessionId) return null;
  const owner = await prisma.user.findFirst({
    where: { authIdentity: { id: authUserId } },
    select: { id: true, timeZone: true },
  });
  return owner ? { owner, authUserId, sessionId } : null;
}

/** Resolve the journal owner only from a server-validated Better Auth session. */
export async function getAuthenticatedOwner(): Promise<OwnerContext | null> {
  const { prisma } = await import("@/lib/db/prisma");
  if (process.env.NODE_ENV !== "production" && process.env.FITJOURNAL_DEV_AUTH_BYPASS !== "false") {
    return prisma.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true, timeZone: true } });
  }
  const session = await getAuthenticatedOwnerSession();
  return session?.owner ?? null;
}

/** Resolver signature shared by the existing user-scoped feature services. */
export async function resolveAuthenticatedOwner(db: PrismaClient): Promise<OwnerContext | null> {
  const owner = await getAuthenticatedOwner();
  if (!owner) return null;
  // Re-check against the service's client so tests/custom database clients cannot
  // accidentally inherit an owner resolved from another database.
  return db.user.findUnique({ where: { id: owner.id }, select: { id: true, timeZone: true } });
}

export async function requireOwner(): Promise<OwnerContext> {
  const owner = await getAuthenticatedOwner();
  if (!owner) throw new Error("Unauthorized");
  return owner;
}
