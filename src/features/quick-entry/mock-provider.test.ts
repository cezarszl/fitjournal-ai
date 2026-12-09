import { describe, expect, it } from "vitest";
import { mockAnalyze } from "./mock-provider";
import { localizeQuickEntryMessage } from "./user-messages";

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
  it("returns deterministic no-entry codes for short unrecognized input in either locale", () => {
    const english = mockAnalyze("ddd", "2026-07-08", "en");
    const polish = mockAnalyze("ddd", "2026-07-08", "pl");
    expect(english).toEqual(polish);
    expect(localizeQuickEntryMessage("en", english.warnings[0])).toBe("No completed meals or physical activities were detected in the provided journal text.");
    expect(localizeQuickEntryMessage("pl", polish.warnings[0])).toBe("W podanym opisie nie wykryto ukończonego posiłku ani aktywności fizycznej.");
    expect(localizeQuickEntryMessage("pl", polish.clarificationNeeds[0])).toContain("Podaj posiłek");
  });
  it("recognizes a German meal and running session and localizes no-entry guidance", () => {
    const result = mockAnalyze("Ich habe 100 g Reis gegessen. Ich bin 5 km in 30 Minuten gelaufen.", "2026-07-08", "de");
    expect(result.meals).toHaveLength(1);
    expect(result.meals[0].items[0]).toMatchObject({ quantity: "100", unit: "g", isEstimate: true, calories: "130" });
    expect(result.activities).toMatchObject([{ type: "RUN", distanceKm: "5", durationMinutes: 30, caloriesBurned: null }]);
    const empty = mockAnalyze("ddd", "2026-07-08", "de");
    expect(localizeQuickEntryMessage("de", empty.warnings[0])).toBe("Es wurden keine abgeschlossenen Mahlzeiten oder Aktivitäten erkannt.");
  });
  it("keeps ambiguous missing-amount nutrition null and reports localized clarification", () => {
    const result = mockAnalyze("I ate some rice", "2026-07-08", "pl");
    expect(result.meals[0].items[0]).toMatchObject({ quantity: null, calories: null, proteinG: null });
    expect(localizeQuickEntryMessage("pl", result.clarificationNeeds[0])).toContain("ilość, jednostkę");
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
