import { describe, expect, it } from "vitest";
import { serializeDailyCoachInput } from "./data";
describe("coach payload minimization", () => {
  it("includes actual journal facts and estimates but omits ids and notes", () => {
    const value = serializeDailyCoachInput({ date: "2026-11-10", meals: [{ id: "secret", date: "2026-11-10", name: "Lunch", eatenAt: null, notes: "private", items: [{ id: "id", name: "rice", quantity: "150", unit: "g", calories: "190", proteinG: "4", carbsG: "42", fatG: "1", isEstimate: true, foodProductId: null, nutritionSource: null }], totals: { calories: "190", proteinG: "4", carbsG: "42", fatG: "1" } }], activities: [], weight: null, totals: { calories: "190", proteinG: "4", carbsG: "42", fatG: "1" } }, null);
    const serialized = JSON.stringify(value);
    expect(serialized).toContain('"isEstimate":true'); expect(serialized).not.toContain("secret"); expect(serialized).not.toContain("private");
  });
});
