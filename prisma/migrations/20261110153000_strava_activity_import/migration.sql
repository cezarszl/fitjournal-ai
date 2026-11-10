-- Proposed Sprint 9B migration. Additive and non-destructive; review before applying.
CREATE TYPE "ActivitySource" AS ENUM ('MANUAL', 'STRAVA');

ALTER TABLE "Activity" ADD COLUMN "userId" TEXT;
UPDATE "Activity" AS a SET "userId" = d."userId"
FROM "DailyLog" AS d WHERE d."id" = a."dailyLogId";
ALTER TABLE "Activity" ALTER COLUMN "userId" SET NOT NULL;

ALTER TABLE "Activity"
  ADD COLUMN "source" "ActivitySource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "externalActivityId" TEXT,
  ADD COLUMN "sourceName" TEXT,
  ADD COLUMN "sourceActivityType" TEXT,
  ADD COLUMN "sourceSportType" TEXT,
  ADD COLUMN "sourceStartedAt" TIMESTAMPTZ(3),
  ADD COLUMN "sourceUpdatedAt" TIMESTAMPTZ(3),
  ADD COLUMN "durationSeconds" INTEGER,
  ADD COLUMN "elapsedDurationSeconds" INTEGER,
  ADD COLUMN "elevationGainM" DECIMAL(10,2),
  ADD COLUMN "deletedAt" TIMESTAMPTZ(3);

CREATE INDEX "Activity_userId_startedAt_idx" ON "Activity"("userId", "startedAt");
CREATE UNIQUE INDEX "Activity_userId_externalActivityId_key" ON "Activity"("userId", "externalActivityId");
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
