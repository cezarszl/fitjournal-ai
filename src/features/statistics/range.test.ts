import { describe, expect, it } from "vitest";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { statisticsPeriod } from "./range";

describe("statistics date periods", () => {
  it("creates inclusive 7, 30, and 90 day boundaries", () => {
    expect(statisticsPeriod("7d", "2026-01-03")).toMatchObject({ startDate: "2025-12-28", endDate: "2026-01-03", dayCount: 7 });
    expect(statisticsPeriod("30d", "2024-03-01")).toMatchObject({ startDate: "2024-02-01", endDate: "2024-03-01", dayCount: 30 });
    expect(statisticsPeriod("90d", "2024-03-01")).toMatchObject({ startDate: "2023-12-03", endDate: "2024-03-01", dayCount: 90 });
  });

  it("uses the local Europe/Berlin calendar date, including across DST changes", () => {
    expect(todayInTimeZone("Europe/Berlin", new Date("2026-03-28T23:30:00.000Z"))).toBe("2026-03-29");
    expect(statisticsPeriod("7d", todayInTimeZone("Europe/Berlin", new Date("2026-03-28T23:30:00.000Z"))).endDate).toBe("2026-03-29");
  });
});
