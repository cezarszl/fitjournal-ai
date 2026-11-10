import Decimal from "decimal.js";

type Nutrients = { calories: string | null; proteinG: string | null; carbsG: string | null; fatG: string | null };
export type ReferenceNutrition = { referenceQuantity: "100"; referenceUnit: "G" | "ML"; calories: string; proteinG: string; carbsG: string; fatG: string };
type Result = { ok: true; value: ReferenceNutrition } | { ok: false; reason: string };

function unitFamily(unit: string): { unit: "G" | "ML"; multiplier: Decimal } | null {
  switch (unit.trim().toLocaleLowerCase("en")) {
    case "g": case "gram": case "grams": return { unit: "G", multiplier: new Decimal(1) };
    case "kg": case "kilogram": case "kilograms": return { unit: "G", multiplier: new Decimal(1000) };
    case "ml": case "milliliter": case "milliliters": case "millilitre": case "millilitres": return { unit: "ML", multiplier: new Decimal(1) };
    case "l": case "liter": case "liters": case "litre": case "litres": return { unit: "ML", multiplier: new Decimal(1000) };
    default: return null;
  }
}

/** Convert full-consumed-quantity nutrients into a FoodProduct's per-100 g/ml reference. */
export function toReferenceNutrition(quantity: string | null, unit: string | null, nutrients: Nutrients): Result {
  if (!quantity?.trim() || !unit?.trim()) return { ok: false, reason: "Enter a consumed quantity and compatible unit." };
  const family = unitFamily(unit);
  if (!family) return { ok: false, reason: "Only g/kg or ml/l quantities can be saved as a food reference." };

  try {
    const consumed = new Decimal(quantity).mul(family.multiplier);
    if (!consumed.isFinite() || !consumed.isPositive()) return { ok: false, reason: "Consumed quantity must be greater than zero." };
    const values = [nutrients.calories, nutrients.proteinG, nutrients.carbsG, nutrients.fatG];
    if (values.some((value) => value === null || value.trim() === "")) return { ok: false, reason: "Complete all four nutrient totals before saving this ingredient." };
    const [calories, proteinG, carbsG, fatG] = values.map((value) => {
      const decimal = new Decimal(value!);
      if (!decimal.isFinite() || decimal.isNegative()) throw new Error("invalid nutrient");
      return decimal.mul(100).div(consumed).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
    });
    return { ok: true, value: { referenceQuantity: "100", referenceUnit: family.unit, calories: calories!, proteinG: proteinG!, carbsG: carbsG!, fatG: fatG! } };
  } catch {
    return { ok: false, reason: "Enter valid non-negative decimal nutrition values." };
  }
}
