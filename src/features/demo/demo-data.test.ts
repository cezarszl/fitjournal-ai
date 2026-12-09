import { describe, expect, it } from "vitest";
import { createDemoFixtures, demoMealTotals, DEMO_REFERENCE_END, formatDemoDate } from "./demo-data";

describe("fictional portfolio fixtures", () => {
  it("creates deterministic 30-day meal, activity, weight, food and goal examples without future dates", () => {
    const first = createDemoFixtures();
    const second = createDemoFixtures();
    expect(first).toEqual(second);
    expect(first.meals).toHaveLength(78);
    expect(new Set(first.meals.map((meal) => meal.date)).size).toBe(26);
    expect(first.activities.some((item) => item.kind === "Laufen")).toBe(true);
    expect(first.activities.some((item) => item.kind === "Tennis")).toBe(true);
    expect(first.activities.some((item) => item.kind === "Krafttraining")).toBe(true);
    expect(first.weights).toHaveLength(15);
    expect(first.foods.length).toBeGreaterThanOrEqual(5);
    expect(first.templates.length).toBeGreaterThanOrEqual(3);
    expect([...first.meals.map((m) => m.date), ...first.activities.map((a) => a.date), ...first.weights.map((w) => w.date)].every((date) => date <= DEMO_REFERENCE_END)).toBe(true);
  });

  it("uses full-quantity food nutrition and locale-specific German date formatting", () => {
    const meal = createDemoFixtures().meals.find((item) => item.date === DEMO_REFERENCE_END)!;
    const total = demoMealTotals(meal.items);
    expect(total.kcal).toBe(meal.items.reduce((sum, item) => sum + item.kcal, 0));
    expect(total.protein).toBeCloseTo(meal.items.reduce((sum, item) => sum + item.protein, 0), 1);
    expect(formatDemoDate(DEMO_REFERENCE_END, "de")).toContain("Nov");
    expect(formatDemoDate(DEMO_REFERENCE_END, "pl")).not.toBe(formatDemoDate(DEMO_REFERENCE_END, "de"));
  });
});
