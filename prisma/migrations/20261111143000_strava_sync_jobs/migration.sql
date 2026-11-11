-- Durable, resumable state for login-triggered Strava activity sweeps.
-- This migration is intentionally additive and MUST be reviewed before apply.
CREATE TYPE "StravaSyncStatus" AS ENUM (
  'QUEUED',
  'RUNNING',
  'COMPLETED',
  'PARTIAL_FAILED',
  'FAILED',
  'RECONNECT_REQUIRED'
);

CREATE TYPE "StravaSyncTrigger" AS ENUM ('LOGIN', 'MANUAL');

CREATE TABLE "StravaSyncState" (
  "userId" TEXT NOT NULL,
  "lastSuccessfulAt" TIMESTAMPTZ(3),
  "lastCompletedThrough" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "StravaSyncState_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "StravaSyncJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "trigger" "StravaSyncTrigger" NOT NULL,
  "status" "StravaSyncStatus" NOT NULL DEFAULT 'QUEUED',
  "scanAfter" TIMESTAMPTZ(3) NOT NULL,
  "scanUntil" TIMESTAMPTZ(3) NOT NULL,
  "cursorPage" INTEGER NOT NULL DEFAULT 1,
  "cursorIndex" INTEGER NOT NULL DEFAULT 0,
  "pageLoaded" BOOLEAN NOT NULL DEFAULT FALSE,
  "pageActivityIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "enqueueSequence" INTEGER NOT NULL DEFAULT 0,
  "queuePublishedAt" TIMESTAMPTZ(3),
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "retryAt" TIMESTAMPTZ(3),
  "leaseUntil" TIMESTAMPTZ(3),
  "importedCount" INTEGER NOT NULL DEFAULT 0,
  "alreadyImportedCount" INTEGER NOT NULL DEFAULT 0,
  "tombstonedCount" INTEGER NOT NULL DEFAULT 0,
  "beforeStartCount" INTEGER NOT NULL DEFAULT 0,
  "unsupportedCount" INTEGER NOT NULL DEFAULT 0,
  "possibleDuplicateCount" INTEGER NOT NULL DEFAULT 0,
  "possibleDuplicateIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "failedCount" INTEGER NOT NULL DEFAULT 0,
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  "startedAt" TIMESTAMPTZ(3),
  "finishedAt" TIMESTAMPTZ(3),
  CONSTRAINT "StravaSyncJob_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "StravaSyncJob_userId_createdAt_idx" ON "StravaSyncJob"("userId", "createdAt");
CREATE INDEX "StravaSyncJob_status_retryAt_idx" ON "StravaSyncJob"("status", "retryAt");
CREATE INDEX "StravaSyncJob_status_leaseUntil_idx" ON "StravaSyncJob"("status", "leaseUntil");

ALTER TABLE "StravaSyncState" ADD CONSTRAINT "StravaSyncState_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StravaSyncJob" ADD CONSTRAINT "StravaSyncJob_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
