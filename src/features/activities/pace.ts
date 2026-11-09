import Decimal from "decimal.js";
import { distanceSchema } from "@/lib/validation/fields";

/** Nearest whole second per kilometre; null means there is no meaningful pace. */
export function runningPace(durationMinutes: number | null | undefined, distanceKm: string | null | undefined): string | null {
  if (!Number.isInteger(durationMinutes) || !durationMinutes || durationMinutes <= 0 || durationMinutes > 1440 ||
      !distanceKm || !distanceSchema.safeParse(distanceKm).success) return null;
  const seconds = new Decimal(durationMinutes).times(60).div(distanceKm).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const totalSeconds = seconds.toNumber();
  const minutes = Math.floor(totalSeconds / 60);
  const remainder = totalSeconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}
