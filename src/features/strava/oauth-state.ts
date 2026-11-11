import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";
import { consumeOAuthState, createSignedState, type OAuthStateBinding } from "./crypto";

const STATE_IDENTIFIER_PREFIX = "fitjournal:strava-oauth-state:v1:";
const STATE_TTL_MS = 5 * 60_000;

function identifierFor(state: string): string {
  const digest = createHash("sha256").update(state).digest("base64url");
  return `${STATE_IDENTIFIER_PREFIX}${digest}`;
}

/** Persist only a short-lived state digest so callback replay is atomically rejected. */
export async function issueOAuthState(db: PrismaClient, secret: Buffer, binding: OAuthStateBinding, now = Date.now()): Promise<string> {
  const state = createSignedState(secret, binding, now);
  const identifier = identifierFor(state);
  await db.$transaction(async (tx) => {
    await tx.authVerification.deleteMany({
      where: { identifier: { startsWith: STATE_IDENTIFIER_PREFIX }, expiresAt: { lte: new Date(now) } },
    });
    await tx.authVerification.create({
      data: { id: randomUUID(), identifier, value: "pending", expiresAt: new Date(now + STATE_TTL_MS) },
    });
  });
  return state;
}

/** Verify cookie, signature, expiry, owner/session binding, then atomically consume exactly once. */
export async function consumeOAuthStateOnce(
  db: PrismaClient,
  cookieValue: string | null,
  returnedValue: string | null,
  secret: Buffer,
  binding: OAuthStateBinding,
  now = Date.now(),
): Promise<boolean> {
  if (!consumeOAuthState(cookieValue, returnedValue, secret, binding, now) || !cookieValue) return false;
  const consumed = await db.authVerification.deleteMany({
    where: { identifier: identifierFor(cookieValue), value: "pending", expiresAt: { gt: new Date(now) } },
  });
  return consumed.count === 1;
}
