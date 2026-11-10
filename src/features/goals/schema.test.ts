import { describe, expect, it } from "vitest";
import { goalsSchema } from "./schema";
const empty = { dailyCalories: null, dailyProteinG: null, dailyCarbsG: null, dailyFatG: null, targetWeightKg: null, weeklyRunningDistanceKm: null };
describe("goals validation", () => {
  it("allows partial goals and independent macro targets", () => expect(goalsSchema.parse({ ...empty, dailyCalories: "2100", dailyProteinG: "80" }).dailyProteinG).toBe("80"));
  it("rejects negative, zero, excessive precision and unexpected ownership fields", () => {
    for (const value of ["-1", "0", "1.2345"]) expect(goalsSchema.safeParse({ ...empty, dailyFatG: value }).success).toBe(false);
    expect(goalsSchema.safeParse({ ...empty, userId: "x" }).success).toBe(false);
  });
});
