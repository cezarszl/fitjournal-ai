import { z } from "zod";
import { calendarDateSchema, instantSchema } from "@/lib/dates/calendar-date";
import { distanceSchema, idSchema, notesSchema, nutrientSchema } from "@/lib/validation/fields";

const activityFields = {
  date: calendarDateSchema,
  type: z.enum(["RUN", "TENNIS", "GYM", "BODYWEIGHT"]),
  startedAt: instantSchema.nullish(),
  durationMinutes: z.number().int().positive().max(1440).nullish(),
  distanceKm: distanceSchema.nullish(),
  caloriesBurned: nutrientSchema.nullish(),
  energyIsEstimate: z.boolean().default(false),
  notes: notesSchema,
};

export const createActivitySchema = z.strictObject(activityFields);
export const updateActivitySchema = z.strictObject({ id: idSchema, ...activityFields });
export const deleteActivitySchema = z.strictObject({ id: idSchema });

export type CreateActivityInput = z.infer<typeof createActivitySchema>;
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;
