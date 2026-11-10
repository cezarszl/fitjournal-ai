"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { journal } from "@/features/journal/server";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import { configuredProvider } from "./provider";
import { ProviderError } from "./provider-error";
import { draftSchema, mapDraftToCommands, modelDraftSchema, prepareModelDraft, type EntryDraft } from "./draft-schema";
import { foodLibrary } from "@/features/foods/server";
import type { FoodProductView } from "@/features/foods/service";

type QuickError = { code: "VALIDATION" | "PROVIDER" | "DATABASE"; message: string; issues?: { path: string; message: string }[] };
type QuickResult<T> = { ok: true; value: T } | { ok: false; error: QuickError };

const analyzeSchema = z.strictObject({ date: calendarDateSchema, text: z.string().trim().min(3).max(2000) });

export async function analyzeQuickEntryAction(raw: unknown): Promise<QuickResult<EntryDraft>> {
  const parsed = analyzeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Enter a description of 3–2000 characters and choose a valid date.", issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) } };
  try {
    const untrusted = await configuredProvider().analyze(parsed.data.text, parsed.data.date);
    const modelDraft = modelDraftSchema.safeParse(untrusted);
    if (!modelDraft.success) return { ok: false, error: { code: "PROVIDER", message: "The analysis was incomplete or invalid. Try describing fewer entries." } };
    const prepared = prepareModelDraft(modelDraft.data);
    const matches = await foodLibrary.findExactMatches(prepared.meals.flatMap((meal) => meal.items.map((item) => item.name)));
    const grouped = new Map<string, FoodProductView[]>();
    if (matches.ok) {
      for (const product of matches.value) grouped.set(product.name.trim().toLocaleLowerCase(), [...(grouped.get(product.name.trim().toLocaleLowerCase()) ?? []), product]);
    }
    const enriched = { ...prepared, meals: prepared.meals.map((meal) => ({ ...meal, items: meal.items.map((item) => {
      const candidates = matches.ok ? grouped.get(item.name.trim().toLocaleLowerCase()) ?? [] : [];
      const candidate = candidates.length === 1 ? candidates[0] : null;
      return { ...item, productSuggestion: candidate ? { id: candidate.id, name: candidate.name, brand: candidate.brand, referenceQuantity: candidate.referenceQuantity, referenceUnit: candidate.referenceUnit, calories: candidate.calories, proteinG: candidate.proteinG, carbsG: candidate.carbsG, fatG: candidate.fatG, nutritionSource: candidate.nutritionSource } : null, selectedProductId: null };
    }) })) };
    const draft = draftSchema.safeParse(enriched);
    if (!draft.success) return { ok: false, error: { code: "PROVIDER", message: "The analysis was incomplete or invalid. Try describing fewer entries." } };
    const textDates = [...new Set(parsed.data.text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])];
    const validMentionedDate = textDates.find((mentioned) => calendarDateSchema.safeParse(mentioned).success);
    if (validMentionedDate) draft.data.mentionedDate = validMentionedDate;
    const differing = textDates.filter((mentioned) => mentioned !== parsed.data.date);
    if (differing.length && !draft.data.warnings.some((warning) => warning.includes(parsed.data.date))) {
      draft.data.warnings.push(`Text mentions ${differing.join(", ")}; entries remain on selected date ${parsed.data.date}.`);
    }
    return { ok: true, value: draft.data };
  } catch (error) {
    return { ok: false, error: { code: "PROVIDER", message: error instanceof ProviderError ? error.message : "The analysis could not be completed. Check AI_PROVIDER configuration." } };
  }
}

export async function approveQuickEntryAction(raw: unknown): Promise<QuickResult<{ mealCount: number; activityCount: number }>> {
  const envelope = z.strictObject({ date: calendarDateSchema, draft: z.unknown() }).safeParse(raw);
  if (!envelope.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid selected date or draft." } };
  const { date, draft } = envelope.data;
  if (JSON.stringify(draft)?.length > 30_000) return { ok: false, error: { code: "VALIDATION", message: "The draft is too large. Analyze a shorter description." } };
  try {
    const mapped = mapDraftToCommands(draft as EntryDraft, date, await localTimeZone());
    if (!mapped.ok) return { ok: false, error: { code: "VALIDATION", message: "Review and complete the highlighted draft fields before saving.", issues: mapped.issues } };
    const saved = await journal.createEntriesAtomically({ date, meals: mapped.meals, activities: mapped.activities });
    if (!saved.ok) return { ok: false, error: { code: saved.error.code === "VALIDATION" ? "VALIDATION" : "DATABASE", message: saved.error.message, issues: saved.error.issues } };
    revalidatePath(`/journal/${date}`);
    return { ok: true, value: { mealCount: saved.value.meals.length, activityCount: saved.value.activities.length } };
  } catch { return { ok: false, error: { code: "DATABASE", message: "The entries could not be saved. Nothing from this approval was committed." } }; }
}
