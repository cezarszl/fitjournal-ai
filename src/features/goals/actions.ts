"use server";
import { revalidatePath } from "next/cache";
import { goals } from "./server";
import { goalsSchema } from "./schema";

export async function saveGoalsAction(raw: unknown) {
  const parsed = goalsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: { message: "Enter positive decimal targets or leave fields blank.", issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } };
  const result = await goals.save(parsed.data);
  if (result.ok) { revalidatePath("/goals"); revalidatePath("/statistics"); revalidatePath("/journal", "page"); }
  return result;
}
