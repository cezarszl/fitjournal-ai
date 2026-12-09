"use server";
import { revalidatePath } from "next/cache";
import { goals } from "./server";
import { goalsSchema } from "./schema";
import { serializeZodIssues } from "@/lib/validation/issue";

export async function saveGoalsAction(raw: unknown) {
  const parsed = goalsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Enter positive decimal targets or leave fields blank.", issues: serializeZodIssues(parsed.error.issues) } };
  const result = await goals.save(parsed.data);
  if (result.ok) { revalidatePath("/goals"); revalidatePath("/statistics"); revalidatePath("/journal", "page"); }
  return result;
}
