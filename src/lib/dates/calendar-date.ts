import { z } from "zod";

export const DEFAULT_TIME_ZONE = "Europe/Berlin";

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function isCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year === 0 || month < 1 || month > 12) return false;

  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1];
}

export const calendarDateSchema = z.string().refine(isCalendarDate, {
  message: "Use a real calendar date in YYYY-MM-DD format",
  params: { validationCode: "invalid_date" },
});

export const instantSchema = z.iso.datetime({ offset: true });

export function toDatabaseDate(date: string): Date {
  const validDate = calendarDateSchema.parse(date);
  // Prisma uses Date as a carrier for PostgreSQL DATE. This is not an event time.
  return new Date(`${validDate}T00:00:00.000Z`);
}

export function fromDatabaseDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function dateInTimeZone(instant: Date, timeZone = DEFAULT_TIME_ZONE): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year.padStart(4, "0")}-${values.month}-${values.day}`;
}

export function todayInTimeZone(timeZone = DEFAULT_TIME_ZONE, now = new Date()): string {
  return dateInTimeZone(now, timeZone);
}

export function instantFallsOnDate(instant: string, date: string, timeZone: string): boolean {
  return dateInTimeZone(new Date(instant), timeZone) === date;
}

export function shiftCalendarDate(date: string, days: number): string | null {
  if (!Number.isInteger(days)) throw new Error("Day shift must be an integer");
  const shifted = toDatabaseDate(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  const result = fromDatabaseDate(shifted);
  return calendarDateSchema.safeParse(result).success ? result : null;
}

export function formatCalendarDate(date: string, locale = "en-US"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(toDatabaseDate(date));
}

export function timeInTimeZone(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.hour}:${values.minute}`;
}

function offsetMinutesAt(instant: Date, timeZone: string): number {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  }).formatToParts(instant).find((part) => part.type === "timeZoneName")?.value;
  if (name === "GMT") return 0;
  const match = /^GMT([+-])(\d{2}):(\d{2})$/.exec(name ?? "");
  if (!match) throw new Error("Could not resolve timezone offset");
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "+" ? minutes : -minutes;
}

export type WallTimeResult =
  | { ok: true; instant: string }
  | { ok: false; message: string };

export function wallTimeToInstant(date: string, time: string, timeZone: string): WallTimeResult {
  if (!calendarDateSchema.safeParse(date).success || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { ok: false, message: "Enter a valid date and time" };
  }
  if (!isValidTimeZone(timeZone)) return { ok: false, message: "The configured timezone is invalid" };

  const wallTimeAsUtc = new Date(`${date}T${time}:00.000Z`).getTime();
  const offsets = new Set<number>();
  for (const hours of [-36, -12, 0, 12, 36]) {
    offsets.add(offsetMinutesAt(new Date(wallTimeAsUtc + hours * 3_600_000), timeZone));
  }

  const matches = [...offsets]
    .map((offset) => new Date(wallTimeAsUtc - offset * 60_000))
    .filter((candidate) => dateInTimeZone(candidate, timeZone) === date && timeInTimeZone(candidate.toISOString(), timeZone) === time);

  if (matches.length === 0) return { ok: false, message: "That local time does not exist because of a daylight saving change" };
  if (matches.length > 1) return { ok: false, message: "That local time occurs twice during a daylight saving change" };
  return { ok: true, instant: matches[0].toISOString() };
}
