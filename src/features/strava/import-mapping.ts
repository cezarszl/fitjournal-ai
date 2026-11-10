import Decimal from "decimal.js";
import { dateInTimeZone } from "@/lib/dates/calendar-date";
import type { StravaActivity, StravaActivityDetail } from "./schema";

const runTypes = new Set(["Run", "TrailRun", "VirtualRun", "Treadmill"]);
const gymTypes = new Set(["WeightTraining", "Crossfit"]);

export function mapStravaType(activity: Pick<StravaActivity, "type" | "sport_type">): "RUN" | "TENNIS" | "GYM" | null {
  const sport = activity.sport_type || activity.type || "";
  if (runTypes.has(sport)) return "RUN";
  if (sport === "Tennis") return "TENNIS";
  if (gymTypes.has(sport)) return "GYM";
  return null;
}

export type StravaImportDraft = {
  externalActivityId: string; type: "RUN" | "TENNIS" | "GYM"; date: string; startedAt: string;
  durationSeconds: number | null; durationMinutes: number | null; elapsedDurationSeconds: number | null;
  distanceKm: string | null; elevationGainM: string | null; sourceName: string;
  sourceActivityType: string | null; sourceSportType: string | null; sourceUpdatedAt: string | null;
};

export type ImportMapping = { supported: true; value: StravaImportDraft } | { supported: false; reason: string };

export function mapStravaActivity(activity: StravaActivityDetail, timeZone = "Europe/Berlin"): ImportMapping {
  const type = mapStravaType(activity);
  if (!type) return { supported: false, reason: `Strava sport “${activity.sport_type || activity.type || "unknown"}” has no safe FitJournal mapping.` };
  if (!activity.start_date) return { supported: false, reason: "This activity has no start timestamp." };
  const started = new Date(activity.start_date);
  if (Number.isNaN(started.valueOf())) return { supported: false, reason: "This activity has an invalid start timestamp." };
  const durationSeconds = activity.moving_time && activity.moving_time > 0 ? activity.moving_time : null;
  return { supported: true, value: {
    externalActivityId: String(activity.id), type, date: dateInTimeZone(started, timeZone), startedAt: started.toISOString(),
    durationSeconds, durationMinutes: durationSeconds == null ? null : Math.ceil(durationSeconds / 60),
    elapsedDurationSeconds: activity.elapsed_time && activity.elapsed_time > 0 ? activity.elapsed_time : null,
    distanceKm: activity.distance == null ? null : new Decimal(activity.distance).div(1000).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3),
    elevationGainM: activity.total_elevation_gain == null ? null : new Decimal(activity.total_elevation_gain).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    sourceName: activity.name, sourceActivityType: activity.type ?? null, sourceSportType: activity.sport_type ?? null,
    sourceUpdatedAt: activity.updated_at ?? null,
  } };
}
