import Decimal from "decimal.js";
import { nutrientSchema, quantitySchema } from "@/lib/validation/fields";

export type ProductNutritionReference = {
  referenceQuantity: string;
  referenceUnit: "G" | "ML";
  calories: string;
  proteinG: string;
  carbsG: string;
  fatG: string;
};
export type CalculatedNutrition = { calories: string; proteinG: string; carbsG: string; fatG: string };
export type NutritionCalculation = { ok: true; value: CalculatedNutrition } | { ok: false; error: "INVALID_QUANTITY" | "INCOMPATIBLE_UNIT" | "INVALID_PRODUCT" };
const conversions: Record<string, { family: "G" | "ML"; factor: string }> = {
  g: { family: "G", factor: "1" }, kg: { family: "G", factor: "1000" },
  ml: { family: "ML", factor: "1" }, l: { family: "ML", factor: "1000" },
};
const nutrients = ["calories", "proteinG", "carbsG", "fatG"] as const;

/** Scales reference nutrients to a full consumed quantity; output is rounded to the MealItem DECIMAL(10,2) scale. */
export function calculateProductNutrition(product: ProductNutritionReference, consumedQuantity: string, consumedUnit: string): NutritionCalculation {
  if (!quantitySchema.safeParse(consumedQuantity).success) return { ok: false, error: "INVALID_QUANTITY" };
  const unit = conversions[consumedUnit.trim().toLowerCase()];
  if (!unit || unit.family !== product.referenceUnit) return { ok: false, error: "INCOMPATIBLE_UNIT" };
  if (!quantitySchema.safeParse(product.referenceQuantity).success || nutrients.some((key) => !nutrientSchema.safeParse(product[key]).success)) return { ok: false, error: "INVALID_PRODUCT" };
  const consumedBase = new Decimal(consumedQuantity).mul(unit.factor);
  const ratio = consumedBase.div(product.referenceQuantity);
  const value = Object.fromEntries(nutrients.map((key) => [key, new Decimal(product[key]).mul(ratio).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)])) as CalculatedNutrition;
  if (nutrients.some((key) => !nutrientSchema.safeParse(value[key]).success)) return { ok: false, error: "INVALID_QUANTITY" };
  return { ok: true, value };
}
