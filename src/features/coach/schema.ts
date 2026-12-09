import { z } from "zod";

const sentence = z.string().trim().min(1).max(500);
export const coachFeedbackSchema = z.strictObject({
  summary: sentence,
  positiveObservations: z.array(sentence).max(5),
  possibleGaps: z.array(sentence).max(5),
  suggestions: z.array(sentence).max(5),
  dataLimitations: z.array(sentence).max(5),
});
export type CoachFeedback = z.infer<typeof coachFeedbackSchema>;
export const coachRequestSchema = z.strictObject({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), language: z.enum(["en", "pl", "de"]) });
