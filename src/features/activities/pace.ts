import Decimal from "decimal.js";
import { distanceSchema } from "@/lib/validation/fields";

/** Nearest whole second per kilometre; null means there is no meaningful pace. */
export function runningPace(durationMinutes: number | null | undefined, distanceKm: string | null | undefined): string | null {
  if (!Number.isInteger(durationMinutes) || !durationMinutes || durationMinutes <= 0 || durationMinutes > 1440 ||
      !distanceKm || !distanceSchema.safeParse(distanceKm).success) return null;
  return runningPaceSeconds(new Decimal(durationMinutes).times(60).toNumber(), distanceKm);
}

export function runningPaceSeconds(durationSeconds: number | null | undefined, distanceKm: string | null | undefined): string | null {
  if (!Number.isSafeInteger(durationSeconds) || !durationSeconds || durationSeconds <= 0 || durationSeconds > 86_400 ||
      !distanceKm || !distanceSchema.safeParse(distanceKm).success) return null;
  const seconds = new Decimal(durationSeconds).div(distanceKm).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const totalSeconds = seconds.toNumber();
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export function formatDurationSeconds(seconds: number | null): string | null {
  if (seconds === null || !Number.isSafeInteger(seconds) || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); const remaining = seconds % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}` : `${minutes}:${String(remaining).padStart(2, "0")}`;
}
