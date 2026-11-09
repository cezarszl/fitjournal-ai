import { z } from "zod";
import { createWeightSchema, updateWeightSchema } from "./schema";
import type { Result } from "@/features/journal/service";

export const weightFormSchema = z.strictObject({ id: z.string().optional(), date: z.string(), weightKg: z.string(), notes: z.string() });
export type WeightFormInput = z.infer<typeof weightFormSchema>;

export function adaptWeightForm(raw: unknown): Result<unknown> {
  const parsed = weightFormSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid weight form", issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) } };
  const { id, date, weightKg, notes } = parsed.data;
  const checked = (id !== undefined ? updateWeightSchema : createWeightSchema).safeParse({ ...(id !== undefined ? { id } : {}), date, weightKg: weightKg.trim(), notes: notes.trim() || null });
  if (!checked.success) return { ok: false, error: { code: "VALIDATION", message: "Check the weight details", issues: checked.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) } };
  return { ok: true, value: checked.data };
}
