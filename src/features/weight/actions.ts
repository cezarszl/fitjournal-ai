"use server";

import { revalidatePath } from "next/cache";
import { journal } from "@/features/journal/server";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import type { Result, WeightView } from "@/features/journal/service";
import { adaptWeightForm, type WeightFormInput } from "./form-adapter";

export async function saveWeightAction(input: WeightFormInput): Promise<Result<WeightView>> {
  const adapted = adaptWeightForm(input);
  if (!adapted.ok) return adapted;
  const result = input.id !== undefined ? await journal.updateWeight(adapted.value) : await journal.createWeight(adapted.value);
  if (result.ok) revalidatePath(`/journal/${input.date}`);
  return result;
}

export async function deleteWeightAction(id: string, date: string): Promise<Result<{ deleted: true }>> {
  const result = await journal.deleteWeight({ id });
  if (result.ok && calendarDateSchema.safeParse(date).success) revalidatePath(`/journal/${date}`);
  return result;
}
