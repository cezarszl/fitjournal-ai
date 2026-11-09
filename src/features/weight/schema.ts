import { z } from "zod";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import { idSchema, notesSchema, weightSchema } from "@/lib/validation/fields";

const weightFields = {
  date: calendarDateSchema,
  weightKg: weightSchema,
  notes: notesSchema,
};

export const createWeightSchema = z.strictObject(weightFields);
export const updateWeightSchema = z.strictObject({ id: idSchema, ...weightFields });
export const deleteWeightSchema = z.strictObject({ id: idSchema });

export type CreateWeightInput = z.infer<typeof createWeightSchema>;
export type UpdateWeightInput = z.infer<typeof updateWeightSchema>;
