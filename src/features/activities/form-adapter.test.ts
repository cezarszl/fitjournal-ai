import { describe, expect, it } from "vitest";
import { adaptActivityForm } from "./form-adapter";

const base = { date: "2026-07-08", type: "RUN", startTime: "08:30", durationMinutes: "30", distanceKm: "5.25", caloriesBurned: "300.50", notes: "Morning" };

describe("activity form adapter", () => {
  it("turns local time and optional text into a validated command", () => {
    expect(adaptActivityForm(base, "Europe/Berlin")).toMatchObject({ ok: true, value: { startedAt: "2026-07-08T06:30:00.000Z", durationMinutes: 30, distanceKm: "5.25", caloriesBurned: "300.50", energyIsEstimate: true } });
  });
  it("uses null for absent values and does not invent energy", () => {
    expect(adaptActivityForm({ ...base, type: "TENNIS", startTime: "", durationMinutes: "", distanceKm: "", caloriesBurned: "", notes: "" }, "Europe/Berlin")).toMatchObject({ ok: true, value: { startedAt: null, durationMinutes: null, distanceKm: null, caloriesBurned: null, energyIsEstimate: false, notes: null } });
  });
  it("clears distance for non-running activity", () => {
    expect(adaptActivityForm({ ...base, type: "GYM" }, "Europe/Berlin")).toMatchObject({ ok: true, value: { distanceKm: null } });
  });
  it.each([{ durationMinutes: "0" }, { durationMinutes: "-3" }, { durationMinutes: "1.5" }, { durationMinutes: "1e3" }, { distanceKm: "0" }, { distanceKm: "bad" }, { caloriesBurned: "-20" }, { type: "SWIM" }])("rejects invalid fields %j", (change) => {
    expect(adaptActivityForm({ ...base, ...change }, "Europe/Berlin").ok).toBe(false);
  });
  it("rejects a nonexistent DST wall time", () => {
    expect(adaptActivityForm({ ...base, date: "2026-03-29", startTime: "02:30" }, "Europe/Berlin")).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });
  it("rejects an empty edit ID instead of treating it as a create", () => {
    expect(adaptActivityForm({ ...base, id: "" }, "Europe/Berlin").ok).toBe(false);
  });
});
