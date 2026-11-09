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
