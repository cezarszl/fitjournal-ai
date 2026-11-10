import { describe, expect, it } from "vitest";
import { foodNamesMatch, normalizeFoodName } from "./name-matching";

describe("conservative food-name matching", () => {
  it("normalizes case, diacritics, punctuation, and whitespace", () => {
    expect(normalizeFoodName("  RYŻ   Biały ")).toBe("ryz bialy");
    expect(foodNamesMatch(" Ryż  ", "ryz" )).toBe(true);
    expect(foodNamesMatch("White rice", "rice")).toBe(false);
  });

  it("recognizes only explicit common generic aliases", () => {
    expect(foodNamesMatch("banany", "Banana")).toBe(true);
    expect(foodNamesMatch("kurczaka", "Chicken")).toBe(true);
    expect(foodNamesMatch("brown rice", "rice")).toBe(false);
  });

  it("does not fuzzy-match similar products", () => {
    expect(foodNamesMatch("Greek yogurt", "Greek yogurt vanilla")).toBe(false);
    expect(foodNamesMatch("Almond milk unsweetened", "Almond milk sweetened")).toBe(false);
  });
});
