import { describe, expect, it } from "vitest";
import { createMealSchema } from "./schema";

const item = {
  name: "Oats",
  quantity: "80",
  unit: "g",
  calories: "311.20",
  proteinG: "13.52",
  carbsG: "53.04",
  fatG: "5.52",
};

describe("meal commands", () => {
  it("rejects an empty meal", () => {
    expect(createMealSchema.safeParse({ date: "2026-11-09", name: "Breakfast", items: [] }).success).toBe(false);
  });

  it.each([
    { quantity: "0" },
    { quantity: "-1" },
    { quantity: "0.0001" },
    { quantity: "10000000" },
    { unit: "" },
    { calories: "-1" },
    { proteinG: "1.234" },
  ])("rejects invalid item values: %j", (change) => {
    const input = { date: "2026-11-09", name: "Breakfast", items: [{ ...item, ...change }] };
    expect(createMealSchema.safeParse(input).success).toBe(false);
  });

  it("rejects a client-supplied userId", () => {
    const input = { date: "2026-11-09", name: "Breakfast", items: [item], userId: "another-user" };
    expect(createMealSchema.safeParse(input).success).toBe(false);
  });

  it("requires an offset or Z on event timestamps", () => {
    const input = { date: "2026-11-09", name: "Breakfast", eatenAt: "2026-11-09T08:00:00", items: [item] };
    expect(createMealSchema.safeParse(input).success).toBe(false);
  });
});
