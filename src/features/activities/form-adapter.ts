import { z } from "zod";
import { createActivitySchema, updateActivitySchema } from "./schema";
import { wallTimeToInstant } from "@/lib/dates/calendar-date";
import type { Result } from "@/features/journal/service";
import { serializeZodIssues } from "@/lib/validation/issue";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";
import type { Locale } from "@/i18n/shared";

export const activityFormSchema = z.strictObject({
  id: z.string().optional(), date: z.string(), type: z.string(), startTime: z.string(),
  durationMinutes: z.string(), distanceKm: z.string(), caloriesBurned: z.string(), notes: z.string(),
});
export type ActivityFormInput = z.infer<typeof activityFormSchema>;

export function adaptActivityForm(raw: unknown, timeZone: string, locale: Locale = "en"): Result<unknown> {
  const parsed = activityFormSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid activity form", issues: serializeZodIssues(parsed.error.issues) } };
  const input = parsed.data;
  const time = input.startTime ? wallTimeToInstant(input.date, input.startTime, timeZone) : null;
  if (time && !time.ok) return { ok: false, error: { code: "VALIDATION", message: "Invalid start time", issues: [{ path: "startTime", code: "invalid_time" }] } };
  const command = {
    ...(input.id !== undefined ? { id: input.id } : {}), date: input.date, type: input.type,
    startedAt: time?.ok ? time.instant : null,
    durationMinutes: input.durationMinutes.trim() ? (/^\d+$/.test(input.durationMinutes.trim()) ? Number(input.durationMinutes.trim()) : Number.NaN) : null,
    distanceKm: input.type === "RUN" ? (normalizeDecimalInput(input.distanceKm, locale) || null) : null,
    caloriesBurned: normalizeDecimalInput(input.caloriesBurned, locale) || null,
    energyIsEstimate: Boolean(input.caloriesBurned.trim()),
    notes: input.notes.trim() || null,
  };
  const checked = (input.id !== undefined ? updateActivitySchema : createActivitySchema).safeParse(command);
  if (!checked.success) return { ok: false, error: { code: "VALIDATION", message: "Check the activity details", issues: serializeZodIssues(checked.error.issues) } };
  return { ok: true, value: checked.data };
}
