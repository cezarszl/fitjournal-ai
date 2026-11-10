import { describe, expect, it } from "vitest";
import { mockAnalyze } from "./mock-provider";

describe("deterministic mock provider", () => {
  it("extracts Polish meal ingredients and a run as editable estimates", () => {
    const result = mockAnalyze("Zjadłem 150 g ryżu i 100 g kurczaka. Pobiegłem 5 km w 30 min.", "2026-07-08");
    expect(result.meals).toHaveLength(1);
    expect(result.meals[0].items).toHaveLength(2);
    expect(result.meals[0].items[0]).toMatchObject({ quantity: "150", unit: "g", isEstimate: true, calories: "195" });
    expect(result.activities).toMatchObject([{ type: "RUN", distanceKm: "5", durationMinutes: 30, caloriesBurned: null }]);
  });
  it("extracts English meal, tennis, and bodyweight notes without inventing energy", () => {
    const result = mockAnalyze("Ate 100 g banana. Played tennis for 60 minutes. Did 20 pushups.", "2026-07-08");
    expect(result.meals).toHaveLength(1);
    expect(result.activities.map((activity) => activity.type)).toEqual(["TENNIS", "BODYWEIGHT"]);
    expect(result.activities.every((activity) => activity.caloriesBurned === null)).toBe(true);
  });
  it("leaves unknown food nutrition null and reports another explicit date", () => {
    const result = mockAnalyze("On 2026-07-09 I ate 2 slices bread.", "2026-07-08");
    expect(result.mentionedDate).toBe("2026-07-09");
    expect(result.warnings.join(" ")).toContain("2026-07-08");
    expect(result.meals[0].items[0].calories).toBeNull();
    expect(result.clarificationNeeds.length).toBeGreaterThan(0);
  });
  it("does not invent an unmentioned meal or activity", () => {
    const result = mockAnalyze("I felt tired today.", "2026-07-08");
    expect(result.meals).toHaveLength(0);
    expect(result.activities).toHaveLength(0);
  });
  it("separates a meal and run connected in one sentence", () => {
    const result = mockAnalyze("Zjadłem 100 g ryżu i pobiegłem 5 km w 30 min", "2026-07-08");
    expect(result.meals).toHaveLength(1);
    expect(result.activities).toHaveLength(1);
  });
  it("returns multiple meals and activities from one description", () => {
    const result = mockAnalyze("Breakfast: ate 100 g banana. Lunch: ate 150 g rice. Ran 5 km in 30 min. Played tennis for 60 minutes.", "2026-07-08");
    expect(result.meals.map((meal) => meal.name)).toEqual(["Breakfast", "Lunch"]);
    expect(result.activities.map((activity) => activity.type)).toEqual(["RUN", "TENNIS"]);
  });
});
