import { describe, expect, it } from "vitest";
import { serializeDailyCoachInput } from "./data";
describe("coach payload minimization", () => {
  it("includes actual journal facts and estimates but omits ids and notes", () => {
    const value = serializeDailyCoachInput({ date: "2026-11-10", meals: [{ id: "secret", date: "2026-11-10", name: "Lunch", eatenAt: null, notes: "private", items: [{ id: "id", name: "rice", quantity: "150", unit: "g", calories: "190", proteinG: "4", carbsG: "42", fatG: "1", isEstimate: true, foodProductId: null, nutritionSource: null }], totals: { calories: "190", proteinG: "4", carbsG: "42", fatG: "1" } }], activities: [], weight: null, totals: { calories: "190", proteinG: "4", carbsG: "42", fatG: "1" } }, null);
    const serialized = JSON.stringify(value);
    expect(serialized).toContain('"isEstimate":true'); expect(serialized).not.toContain("secret"); expect(serialized).not.toContain("private");
  });
  it("includes Strava provenance and exact moving/elapsed seconds for daily coaching", () => {
    const payload = serializeDailyCoachInput({ date: "2026-11-10", meals: [], activities: [{ id: "journal-id", date: "2026-11-10", type: "RUN", startedAt: "2026-11-10T07:00:00Z", durationMinutes: 30, durationSeconds: 1799, elapsedDurationSeconds: 1900, distanceKm: "5", elevationGainM: "20", caloriesBurned: null, energyIsEstimate: false, notes: null, source: "STRAVA", externalActivityId: "12345", sourceName: "Morning run" }], weight: null, totals: { calories: "0", proteinG: "0", carbsG: "0", fatG: "0" } }, null);
    expect(payload.activities[0]).toMatchObject({ source: "STRAVA", movingDurationSeconds: 1799, elapsedDurationSeconds: 1900, distanceKm: "5" });
    expect(JSON.stringify(payload)).not.toContain("12345");
  });
});
