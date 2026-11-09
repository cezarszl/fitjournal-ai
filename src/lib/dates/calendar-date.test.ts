import { describe, expect, it } from "vitest";
import {
  calendarDateSchema,
  dateInTimeZone,
  fromDatabaseDate,
  instantFallsOnDate,
  shiftCalendarDate,
  wallTimeToInstant,
  toDatabaseDate,
  todayInTimeZone,
} from "./calendar-date";

describe("calendar dates", () => {
  it.each(["2024-02-29", "2000-02-29", "2026-11-09"])("accepts %s", (date) => {
    expect(calendarDateSchema.safeParse(date).success).toBe(true);
  });

  it.each(["2023-02-29", "1900-02-29", "2100-02-29", "2026-04-31", "2026-13-01", "0000-01-01", "2026-1-9", "2026-11-09T00:00:00Z"])(
    "rejects %s",
    (date) => expect(calendarDateSchema.safeParse(date).success).toBe(false),
  );

  it("round-trips a date-only value through Prisma's UTC Date carrier", () => {
    expect(fromDatabaseDate(toDatabaseDate("2026-03-29"))).toBe("2026-03-29");
  });

  it("navigates calendar days across month, leap day, and daylight saving", () => {
    expect(shiftCalendarDate("2024-02-28", 1)).toBe("2024-02-29");
    expect(shiftCalendarDate("2024-02-29", 1)).toBe("2024-03-01");
    expect(shiftCalendarDate("2026-03-29", -1)).toBe("2026-03-28");
    expect(shiftCalendarDate("2026-10-25", 1)).toBe("2026-10-26");
  });
});

describe("IANA timezone days", () => {
  it("uses the user's timezone when UTC is on a different date", () => {
    expect(todayInTimeZone("Europe/Berlin", new Date("2026-11-08T23:30:00Z"))).toBe("2026-11-09");
    expect(dateInTimeZone(new Date("2026-11-08T23:30:00Z"), "America/Los_Angeles")).toBe("2026-11-08");
  });

  it("handles both daylight-saving transitions without shifting the journal date", () => {
    expect(dateInTimeZone(new Date("2026-03-28T23:30:00Z"), "Europe/Berlin")).toBe("2026-03-29");
    expect(dateInTimeZone(new Date("2026-03-29T22:30:00Z"), "Europe/Berlin")).toBe("2026-03-30");
    expect(dateInTimeZone(new Date("2026-10-25T00:30:00Z"), "Europe/Berlin")).toBe("2026-10-25");
    expect(dateInTimeZone(new Date("2026-10-25T01:30:00Z"), "Europe/Berlin")).toBe("2026-10-25");
  });

  it("compares an offset-aware event with the selected local date", () => {
    expect(instantFallsOnDate("2026-11-08T23:30:00Z", "2026-11-09", "Europe/Berlin")).toBe(true);
    expect(instantFallsOnDate("2026-11-08T23:30:00Z", "2026-11-08", "Europe/Berlin")).toBe(false);
  });

  it("converts ordinary wall times and rejects DST gaps and overlaps", () => {
    expect(wallTimeToInstant("2026-11-09", "08:30", "Europe/Berlin")).toEqual({
      ok: true,
      instant: "2026-11-09T07:30:00.000Z",
    });
    expect(wallTimeToInstant("2026-03-29", "02:30", "Europe/Berlin").ok).toBe(false);
    expect(wallTimeToInstant("2026-10-25", "02:30", "Europe/Berlin").ok).toBe(false);
  });
});
