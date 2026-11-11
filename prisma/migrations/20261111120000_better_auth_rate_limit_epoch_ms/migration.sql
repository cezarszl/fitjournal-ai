-- Better Auth stores rate-limit timestamps as epoch milliseconds (BigInt).
-- Preserve existing timestamp values exactly to millisecond precision.
ALTER TABLE "AuthRateLimit"
  ALTER COLUMN "lastRequest" TYPE BIGINT
  USING (EXTRACT(EPOCH FROM "lastRequest") * 1000)::BIGINT;
