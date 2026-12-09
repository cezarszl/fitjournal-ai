import { z } from "zod";
import { createWeightSchema, updateWeightSchema } from "./schema";
import type { Result } from "@/features/journal/service";
import { serializeZodIssues } from "@/lib/validation/issue";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";
import type { Locale } from "@/i18n/shared";

export const weightFormSchema = z.strictObject({ id: z.string().optional(), date: z.string(), weightKg: z.string(), notes: z.string() });
export type WeightFormInput = z.infer<typeof weightFormSchema>;

export function adaptWeightForm(raw: unknown, locale: Locale = "en"): Result<unknown> {
  const parsed = weightFormSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid weight form", issues: serializeZodIssues(parsed.error.issues) } };
  const { id, date, weightKg, notes } = parsed.data;
  const checked = (id !== undefined ? updateWeightSchema : createWeightSchema).safeParse({ ...(id !== undefined ? { id } : {}), date, weightKg: normalizeDecimalInput(weightKg, locale), notes: notes.trim() || null });
  if (!checked.success) return { ok: false, error: { code: "VALIDATION", message: "Check the weight details", issues: serializeZodIssues(checked.error.issues) } };
  return { ok: true, value: checked.data };
}
