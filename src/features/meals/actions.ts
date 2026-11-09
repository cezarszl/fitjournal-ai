"use server";

import { revalidatePath } from "next/cache";
import { journal } from "@/features/journal/server";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { calendarDateSchema, wallTimeToInstant } from "@/lib/dates/calendar-date";
import type { MealView, Result } from "@/features/journal/service";
import { z } from "zod";

const formMealSchema = z.strictObject({ id: z.string().optional(), date: z.string(), name: z.string(), time: z.string(), notes: z.string(), items: z.array(z.unknown()) });
export type FormMeal = z.infer<typeof formMealSchema>;

async function prepare(input: FormMeal) {
  const date = calendarDateSchema.safeParse(input.date);
  if (!date.success) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Invalid journal date", issues: [{ path: "date", message: "Enter a real YYYY-MM-DD date" }] } };
  if (!input.time) return { ok: true as const, data: { ...input, eatenAt: null, notes: input.notes || null } };
  const time = wallTimeToInstant(input.date, input.time, await localTimeZone());
  if (!time.ok) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Invalid eating time", issues: [{ path: "time", message: time.message }] } };
  return { ok: true as const, data: { ...input, eatenAt: time.instant, notes: input.notes || null } };
}

export async function saveMealAction(rawInput: FormMeal): Promise<Result<MealView>> {
  const parsed = formMealSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid meal form", issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) } };
  const input = parsed.data;
  const prepared = await prepare(input);
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const { time: _time, ...dataWithId } = prepared.data;
  void _time;
  const { id: _id, ...createData } = dataWithId;
  void _id;
  const data = input.id ? dataWithId : createData;
  const result = input.id ? await journal.updateMeal(data) : await journal.createMeal(data);
  if (result.ok) revalidatePath(`/journal/${input.date}`);
  return result;
}

export async function deleteMealAction(id: string, date: string): Promise<Result<{ deleted: true }>> {
  const result = await journal.deleteMeal({ id });
  if (result.ok && calendarDateSchema.safeParse(date).success) revalidatePath(`/journal/${date}`);
  return result;
}
