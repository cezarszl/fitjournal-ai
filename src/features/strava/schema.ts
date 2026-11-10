import { z } from "zod";

const nullableNumber = z.number().finite().nonnegative().nullable();
export const stravaActivitySchema = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  name: z.string().max(300).default("Strava activity"),
  type: z.string().max(80).nullable().optional(),
  sport_type: z.string().max(80).nullable().optional(),
  start_date: z.string().datetime({ offset: true }).nullable().optional(),
  distance: nullableNumber.optional(),
  moving_time: z.number().int().nonnegative().nullable().optional(),
  elapsed_time: z.number().int().nonnegative().nullable().optional(),
  total_elevation_gain: nullableNumber.optional(),
  athlete: z.object({ id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).nullable().optional(),
  updated_at: z.string().datetime({ offset: true }).nullable().optional(),
});
export const stravaActivitiesSchema = z.array(stravaActivitySchema).max(200);
export const stravaActivityDetailSchema = stravaActivitySchema.extend({ athlete: z.object({ id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }) });
export type StravaActivity = z.infer<typeof stravaActivitySchema>;
export type StravaActivityDetail = z.infer<typeof stravaActivityDetailSchema>;

export const pageSchema = z.coerce.number().int().min(1).max(100);
