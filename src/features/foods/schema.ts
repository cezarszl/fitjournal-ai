import { z } from "zod";
import { idSchema, nameSchema, notesSchema, nutrientSchema, quantitySchema } from "@/lib/validation/fields";

export const foodReferenceUnitSchema = z.enum(["G", "ML"]);
export const nutritionSourceSchema = z.enum(["USER_LABEL", "ESTIMATE"]);
export const foodProductMatchSchema = z.strictObject({
  id: idSchema, name: nameSchema, brand: z.string().nullable(),
  referenceQuantity: quantitySchema, referenceUnit: foodReferenceUnitSchema,
  calories: nutrientSchema, proteinG: nutrientSchema, carbsG: nutrientSchema, fatG: nutrientSchema,
  nutritionSource: nutritionSourceSchema,
});
const foodFields = {
  name: nameSchema,
  brand: z.string().trim().max(120).nullable(),
  referenceQuantity: quantitySchema,
  referenceUnit: foodReferenceUnitSchema,
  calories: nutrientSchema,
  proteinG: nutrientSchema,
  carbsG: nutrientSchema,
  fatG: nutrientSchema,
  nutritionSource: nutritionSourceSchema,
};
export const createFoodProductSchema = z.strictObject(foodFields);
export const updateFoodProductSchema = z.strictObject({ id: idSchema, ...foodFields });
export const deleteFoodProductSchema = z.strictObject({ id: idSchema });
export type FoodProductInput = z.infer<typeof createFoodProductSchema>;

export const templateItemSchema = z.strictObject({
  foodProductId: idSchema.nullable(),
  nutritionSource: nutritionSourceSchema.nullable(),
  ingredientName: nameSchema,
  quantity: quantitySchema,
  unit: z.string().trim().min(1).max(30),
  calories: nutrientSchema,
  proteinG: nutrientSchema,
  carbsG: nutrientSchema,
  fatG: nutrientSchema,
  isEstimate: z.boolean(),
});
const templateFields = {
  name: nameSchema,
  description: notesSchema,
  items: z.array(templateItemSchema).min(1).max(50),
};
export const createMealTemplateSchema = z.strictObject(templateFields);
export const updateMealTemplateSchema = z.strictObject({ id: idSchema, ...templateFields });
export const deleteMealTemplateSchema = z.strictObject({ id: idSchema });
export const saveMealAsTemplateSchema = z.strictObject({ mealId: idSchema, name: nameSchema, description: notesSchema });
export const ownedTemplateSchema = z.strictObject({ id: idSchema });
export type MealTemplateInput = z.infer<typeof createMealTemplateSchema>;
