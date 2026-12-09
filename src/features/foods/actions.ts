"use server";
import { revalidatePath } from "next/cache";
import { journal } from "@/features/journal/server";
import { createMealSchema } from "@/features/meals/schema";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import { foodLibrary } from "./server";
import { serializeZodIssues } from "@/lib/validation/issue";

export async function searchFoodProductsAction(search: string) { return foodLibrary.listProducts(search); }
export async function createFoodProductAction(raw: unknown) { const result = await foodLibrary.createProduct(raw); if (result.ok) revalidatePath("/foods"); return result; }
export async function updateFoodProductAction(raw: unknown) { const result = await foodLibrary.updateProduct(raw); if (result.ok) { revalidatePath("/foods"); revalidatePath("/journal", "page"); } return result; }
export async function deleteFoodProductAction(raw: unknown) { const result = await foodLibrary.deleteProduct(raw); if (result.ok) { revalidatePath("/foods"); revalidatePath("/journal", "page"); } return result; }
export async function createMealTemplateAction(raw: unknown) { const result = await foodLibrary.createTemplate(raw); if (result.ok) revalidatePath("/foods"); return result; }
export async function updateMealTemplateAction(raw: unknown) { const result = await foodLibrary.updateTemplate(raw); if (result.ok) revalidatePath("/foods"); return result; }
export async function deleteMealTemplateAction(raw: unknown) { const result = await foodLibrary.deleteTemplate(raw); if (result.ok) revalidatePath("/foods"); return result; }
export async function saveMealAsTemplateAction(raw: unknown) { const result = await foodLibrary.saveMealAsTemplate(raw); if (result.ok) revalidatePath("/foods"); return result; }

export async function applyMealTemplateAction(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Invalid saved meal draft." } };
  const envelope = raw as Record<string, unknown>;
  if (typeof envelope.templateId !== "string" || !calendarDateSchema.safeParse(envelope.date).success) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Choose a saved meal and valid journal date." } };
  const owned = await foodLibrary.getTemplate(envelope.templateId);
  if (!owned.ok) return { ok: false as const, error: { code: "NOT_FOUND" as const, message: "Saved meal not found for this local user." } };
  const parsed = createMealSchema.safeParse(envelope.meal);
  if (!parsed.success || parsed.data.date !== envelope.date) return { ok: false as const, error: { code: "VALIDATION" as const, message: "Review the saved meal preview before applying it.", issues: parsed.success ? undefined : serializeZodIssues(parsed.error.issues) } };
  const result = await journal.createMeal(parsed.data);
  if (result.ok) revalidatePath(`/journal/${parsed.data.date}`);
  return result;
}
