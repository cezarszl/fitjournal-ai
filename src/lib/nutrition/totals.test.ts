import { describe, expect, it } from "vitest";
import { dailyNutritionTotals, mealNutritionTotals } from "./totals";

describe("nutrition totals", () => {
  it("adds exact decimal values without multiplying by consumed quantity", () => {
    const items = [
      { quantity: "2", calories: "0.10", proteinG: "0.10", carbsG: "0.20", fatG: "0.30" },
      { quantity: "3", calories: "0.20", proteinG: "0.20", carbsG: "0.30", fatG: "0.40" },
    ];

    expect(mealNutritionTotals(items)).toEqual({ calories: "0.3", proteinG: "0.3", carbsG: "0.5", fatG: "0.7" });
  });

  it("sums meals for a day and returns zeros for an empty day", () => {
    const meals = [
      { items: [{ calories: "311.20", proteinG: "13.52", carbsG: "53.04", fatG: "5.52" }] },
      { items: [{ calories: "100.00", proteinG: "6.80", carbsG: "9.60", fatG: "4.00" }] },
    ];
    expect(dailyNutritionTotals(meals)).toEqual({ calories: "411.2", proteinG: "20.32", carbsG: "62.64", fatG: "9.52" });
    expect(dailyNutritionTotals([])).toEqual({ calories: "0", proteinG: "0", carbsG: "0", fatG: "0" });
  });
});
