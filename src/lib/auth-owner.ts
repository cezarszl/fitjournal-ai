import "server-only";

import { headers } from "next/headers";
import type { PrismaClient } from "@/generated/prisma/client";
import { LOCAL_USER_ID } from "@/lib/db/local-user";

export type OwnerContext = { id: string; timeZone: string };

/** Resolve the journal owner only from a server-validated Better Auth session. */
export async function getAuthenticatedOwner(): Promise<OwnerContext | null> {
  const { prisma } = await import("@/lib/db/prisma");
  if (process.env.NODE_ENV !== "production" && process.env.FITJOURNAL_DEV_AUTH_BYPASS !== "false") {
    return prisma.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true, timeZone: true } });
  }
  const authModule = await import("@/lib/auth");
  if (process.env.NODE_ENV === "production") authModule.assertAuthConfiguration();
  const { auth } = authModule;
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) {
    // Production never falls back to the fixed development identity.
    return null;
  }
  return prisma.user.findFirst({
    where: { authIdentity: { id: session.user.id } },
    select: { id: true, timeZone: true },
  });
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
