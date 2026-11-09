"use server";

import { revalidatePath } from "next/cache";
import { journal } from "@/features/journal/server";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import type { ActivityView, Result } from "@/features/journal/service";
import { adaptActivityForm, type ActivityFormInput } from "./form-adapter";

export async function saveActivityAction(input: ActivityFormInput): Promise<Result<ActivityView>> {
  const adapted = adaptActivityForm(input, await localTimeZone());
  if (!adapted.ok) return adapted;
  const result = input.id !== undefined ? await journal.updateActivity(adapted.value) : await journal.createActivity(adapted.value);
  if (result.ok) revalidatePath(`/journal/${input.date}`);
  return result;
}

export async function deleteActivityAction(id: string, date: string): Promise<Result<{ deleted: true }>> {
  const result = await journal.deleteActivity({ id });
  if (result.ok && calendarDateSchema.safeParse(date).success) revalidatePath(`/journal/${date}`);
  return result;
}
