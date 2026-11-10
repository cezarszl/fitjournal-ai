-- Proposed Sprint 9A migration. Do not apply until reviewed and approved.
CREATE TABLE "StravaConnection" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "athleteId" TEXT NOT NULL,
    "grantedScopes" TEXT[] NOT NULL,
    "accessTokenEncrypted" TEXT NOT NULL,
    "refreshTokenEncrypted" TEXT NOT NULL,
    "accessTokenExpiresAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "StravaConnection_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StravaConnection_userId_key" ON "StravaConnection"("userId");
CREATE INDEX "StravaConnection_athleteId_idx" ON "StravaConnection"("athleteId");

ALTER TABLE "StravaConnection" ADD CONSTRAINT "StravaConnection_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
