import { describe, expect, it } from "vitest";
import { getStravaImportStartDate, isEligibleStravaJournalDate, stravaAfterEpochSeconds, stravaImportStartInstant } from "./import-window";

describe("automatic Strava import window", () => {
  it("validates the configured start as a strict calendar date", () => {
    expect(getStravaImportStartDate("2026-11-12")).toBe("2026-11-12");
    expect(getStravaImportStartDate("2024-02-29")).toBe("2024-02-29");
    expect(() => getStravaImportStartDate("2025-02-29")).toThrow(/YYYY-MM-DD/);
    expect(() => getStravaImportStartDate("2026-2-12")).toThrow(/YYYY-MM-DD/);
  });

  it("enforces the Berlin journal-date boundary around midnight", () => {
    expect(isEligibleStravaJournalDate("2026-11-11T22:59:59.000Z", "2026-11-12")).toBe(false);
    expect(isEligibleStravaJournalDate("2026-11-11T23:00:00.000Z", "2026-11-12")).toBe(true);
  });

  it("resolves Berlin midnight across daylight-saving transitions", () => {
    expect(stravaImportStartInstant("2026-03-29").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(stravaImportStartInstant("2026-10-25").toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(stravaAfterEpochSeconds("2026-11-12")).toBe(Math.floor(Date.parse("2026-11-11T23:00:00Z") / 1000) - 1);
  });
});
