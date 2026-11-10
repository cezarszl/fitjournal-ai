import { z } from "zod";
import { calendarDateSchema, instantSchema } from "@/lib/dates/calendar-date";
import { idSchema, nameSchema, notesSchema, nutrientSchema, quantitySchema } from "@/lib/validation/fields";
import { nutritionSourceSchema } from "@/features/foods/schema";

export const mealItemSchema = z.strictObject({
  name: nameSchema,
  foodProductId: idSchema.nullable().default(null),
  nutritionSource: nutritionSourceSchema.nullable().default(null),
  quantity: quantitySchema,
  unit: z.string().trim().min(1).max(30),
  // These values cover the entire consumed quantity, not one unit or portion.
  calories: nutrientSchema,
  proteinG: nutrientSchema,
  carbsG: nutrientSchema,
  fatG: nutrientSchema,
  isEstimate: z.boolean().default(false),
});

const mealFields = {
  date: calendarDateSchema,
  name: nameSchema,
  eatenAt: instantSchema.nullish(),
  notes: notesSchema,
  items: z.array(mealItemSchema).min(1).max(50),
};

export const createMealSchema = z.strictObject(mealFields);
export const updateMealSchema = z.strictObject({ id: idSchema, ...mealFields });
export const deleteMealSchema = z.strictObject({ id: idSchema });

export type CreateMealInput = z.infer<typeof createMealSchema>;
export type UpdateMealInput = z.infer<typeof updateMealSchema>;
