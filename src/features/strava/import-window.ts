import { calendarDateSchema, dateInTimeZone, wallTimeToInstant } from "@/lib/dates/calendar-date";

export const STRAVA_TRACKING_TIME_ZONE = "Europe/Berlin";
export const DEFAULT_STRAVA_IMPORT_START_DATE = "2026-11-12";

export function getStravaImportStartDate(value = process.env.STRAVA_IMPORT_START_DATE): string {
  const parsed = calendarDateSchema.safeParse(value ?? DEFAULT_STRAVA_IMPORT_START_DATE);
  if (!parsed.success) throw new Error("STRAVA_IMPORT_START_DATE must be a real YYYY-MM-DD calendar date.");
  return parsed.data;
}

/** Berlin midnight as an instant; DST-aware and independent of server timezone. */
export function stravaImportStartInstant(startDate = getStravaImportStartDate()): Date {
  const start = calendarDateSchema.parse(startDate);
  const wallTime = wallTimeToInstant(start, "00:00", STRAVA_TRACKING_TIME_ZONE);
  if (!wallTime.ok) throw new Error("Could not resolve the Strava import date in Europe/Berlin.");
  return new Date(wallTime.instant);
}

export function isEligibleStravaJournalDate(activityInstant: Date | string, startDate = getStravaImportStartDate()): boolean {
  const instant = activityInstant instanceof Date ? activityInstant : new Date(activityInstant);
  if (Number.isNaN(instant.valueOf())) return false;
  return dateInTimeZone(instant, STRAVA_TRACKING_TIME_ZONE) >= calendarDateSchema.parse(startDate);
}

/** Strava's `after` filter is exclusive, so subtract one second at midnight. */
export function stravaAfterEpochSeconds(startDate = getStravaImportStartDate()): number {
  return Math.floor(stravaImportStartInstant(startDate).getTime() / 1000) - 1;
}
