import { describe, expect, it } from "vitest";
import { createActivitySchema } from "./schema";

describe("activity commands", () => {
  it("rejects negative duration, distance, and energy", () => {
    for (const change of [{ durationMinutes: -1 }, { distanceKm: "-1" }, { caloriesBurned: "-1" }]) {
      expect(createActivitySchema.safeParse({ date: "2026-11-09", type: "RUN", ...change }).success).toBe(false);
    }
  });

  it("accepts a gym session without distance", () => {
    expect(createActivitySchema.safeParse({ date: "2026-11-09", type: "GYM", durationMinutes: 45 }).success).toBe(true);
  });
});
