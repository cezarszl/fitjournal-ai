import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DailyNutritionSummary } from "./daily-nutrition-summary";

const totals = { calories: "0", proteinG: "0", carbsG: "0", fatG: "0" };

describe("daily nutrition summary", () => {
  it("distinguishes no records from recorded zero and shows a configured calorie target", () => {
    const goals = { dailyCalories: "2000", dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null };
    const missing = renderToStaticMarkup(createElement(DailyNutritionSummary, { locale: "en", totals, goals, hasMeals: false }));
    const recorded = renderToStaticMarkup(createElement(DailyNutritionSummary, { locale: "en", totals, goals, hasMeals: true }));
    expect(missing).toContain("No food records");
    expect(missing).toContain("/ 2,000 target");
    expect(missing).toContain("No food records");
    expect(recorded).toContain(">0</span>");
    expect(recorded).toContain("Remaining 2,000 kcal");
  });

  it("shows independent macro progress and marks an exceeded target", () => {
    const goals = { dailyCalories: null, dailyProteinG: "100", dailyCarbsG: "200", dailyFatG: "50", targetWeightKg: null, weeklyRunningDistanceKm: null };
    const markup = renderToStaticMarkup(createElement(DailyNutritionSummary, {
      locale: "en", goals, hasMeals: true,
      totals: { calories: "1900", proteinG: "110", carbsG: "150", fatG: "60" },
    }));
    expect(markup).toContain("Exceeded by 10 g");
    expect(markup).toContain("aria-label=\"Protein\"");
    expect(markup).toContain("aria-label=\"Carbohydrates\"");
    expect(markup).toContain("aria-label=\"Fat\"");
    expect(markup).toContain("aria-valuenow=\"100\"");
    expect(markup).toContain("No target configured");
  });

  it("renders Polish translations and keeps nutrition targets optional", () => {
    const markup = renderToStaticMarkup(createElement(DailyNutritionSummary, { locale: "pl", totals, goals: null, hasMeals: true }));
    expect(markup).toContain("Spożyte kalorie");
    expect(markup).toContain("Nie ustawiono celu");
    expect(markup).toContain("Zarządzaj celami");
  });

  it.each([
    ["pl", "182,81 / 400 g"],
    ["en", "182.81 / 400 g"],
  ] as const)("keeps formatted macro value and unit together in %s", (locale, valueLabel) => {
    const goals = { dailyCalories: null, dailyProteinG: "100", dailyCarbsG: "400", dailyFatG: "50", targetWeightKg: null, weeklyRunningDistanceKm: null };
    const markup = renderToStaticMarkup(createElement(DailyNutritionSummary, {
      locale, goals, hasMeals: true,
      totals: { calories: "1900", proteinG: "75", carbsG: "182.81", fatG: "40" },
    }));
    expect(markup).toContain(`whitespace-nowrap tabular-nums text-muted-foreground">${valueLabel}</span>`);
    expect(markup).toContain(`class="whitespace-nowrap">${locale === "pl" ? "182,81" : "182.81"}<span`);
  });
});
