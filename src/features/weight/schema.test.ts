import { describe, expect, it } from "vitest";
import { createWeightSchema } from "./schema";

describe("weight commands", () => {
  it("rejects zero, negative values, and excess precision", () => {
    for (const weightKg of ["0", "-1", "75.001", "10000.00"]) {
      expect(createWeightSchema.safeParse({ date: "2026-11-09", weightKg }).success).toBe(false);
    }
  });
});
