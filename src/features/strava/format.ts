import Decimal from "decimal.js";
import type { StravaActivity } from "./schema";

export type StravaActivityView = {
  id: string; name: string; type: string; startDate: string | null; berlinDate: string | null; berlinTime: string | null;
  distanceKm: string | null; movingTime: string | null; elapsedTime: string | null; pace: string | null; elevationM: string | null;
  supportedType: "RUN" | "TENNIS" | "GYM" | null; importStatus: "NEW" | "IMPORTED" | "DELETED" | "UNSUPPORTED";
  possibleDuplicate: boolean;
};

export function paceForSecondsAndMeters(seconds: number | null | undefined, meters: number | null | undefined): string | null {
  if (!Number.isSafeInteger(seconds) || !seconds || seconds <= 0 || typeof meters !== "number" || !Number.isFinite(meters) || meters <= 0) return null;
  const paceSeconds = new Decimal(seconds).times(1000).div(meters).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  if (!Number.isSafeInteger(paceSeconds) || paceSeconds <= 0) return null;
  return `${Math.floor(paceSeconds / 60)}:${String(paceSeconds % 60).padStart(2, "0")}`;
}

function formatDuration(seconds: number | null | undefined): string | null {
  if (!Number.isSafeInteger(seconds) || seconds == null || seconds < 0) return null;
  const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); const remaining = seconds % 60;
  return hours ? `${hours}h ${String(minutes).padStart(2, "0")}m` : `${minutes}m ${String(remaining).padStart(2, "0")}s`;
}

export function toActivityView(activity: StravaActivity, timeZone = "Europe/Berlin"): StravaActivityView {
  let berlinDate: string | null = null; let berlinTime: string | null = null;
  if (activity.start_date) {
    const instant = new Date(activity.start_date);
    if (!Number.isNaN(instant.valueOf())) {
      const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(instant);
      const get = (type: string) => parts.find((part) => part.type === type)?.value;
      const year = get("year"), month = get("month"), day = get("day");
      if (year && month && day) berlinDate = `${year}-${month}-${day}`;
      berlinTime = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(instant);
    }
  }
  const isRun = [activity.type, activity.sport_type].some((value) => value === "Run" || value === "TrailRun" || value === "VirtualRun" || value === "Treadmill");
  return {
    id: String(activity.id), name: activity.name, type: activity.sport_type || activity.type || "Activity",
    startDate: activity.start_date ?? null, berlinDate, berlinTime,
    distanceKm: activity.distance == null ? null : new Decimal(activity.distance).div(1000).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    movingTime: formatDuration(activity.moving_time), elapsedTime: formatDuration(activity.elapsed_time),
    pace: isRun ? paceForSecondsAndMeters(activity.moving_time, activity.distance) : null,
    elevationM: activity.total_elevation_gain == null ? null : new Decimal(activity.total_elevation_gain).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0),
    supportedType: null, importStatus: "NEW", possibleDuplicate: false,
  };
}
