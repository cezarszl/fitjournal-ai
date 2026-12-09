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
import { foodNamesMatch } from "@/features/foods/name-matching";
import { toReferenceNutrition } from "@/features/foods/reference-calculator";
import { nameSchema } from "@/lib/validation/fields";
import { getLocale } from "next-intl/server";
import { selectedJournalDateWarning } from "./user-messages";
import { requireOwner } from "@/lib/auth-owner";
import { serializeZodIssues } from "@/lib/validation/issue";

type QuickError = { code: "VALIDATION" | "PROVIDER" | "DATABASE" | "UNAUTHORIZED"; message: string; issues?: import("@/lib/validation/issue").ValidationIssue[] };
type QuickResult<T> = { ok: true; value: T } | { ok: false; error: QuickError };

const analyzeSchema = z.strictObject({ date: calendarDateSchema, text: z.string().trim().min(3).max(2000) });

export async function analyzeQuickEntryAction(raw: unknown): Promise<QuickResult<EntryDraft>> {
  try { await requireOwner(); } catch { return { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to continue." } }; }
  const parsed = analyzeSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: { code: "VALIDATION", message: "Enter a description of 3–2000 characters and choose a valid date.", issues: serializeZodIssues(parsed.error.issues) } };
  try {
    const requestedLocale = await getLocale();
    const locale = requestedLocale === "pl" || requestedLocale === "de" ? requestedLocale : "en";
    const untrusted = await configuredProvider().analyze(parsed.data.text, parsed.data.date, locale);
    const modelDraft = modelDraftSchema.safeParse(untrusted);
    if (!modelDraft.success) return { ok: false, error: { code: "PROVIDER", message: "The analysis was incomplete or invalid. Try describing fewer entries." } };
    const prepared = prepareModelDraft(modelDraft.data);
    const matches = await foodLibrary.findExactMatches(prepared.meals.flatMap((meal) => meal.items.map((item) => item.name)));
    const enriched = { ...prepared, meals: prepared.meals.map((meal) => ({ ...meal, items: meal.items.map((item) => {
      const candidates = matches.ok ? matches.value.filter((product: FoodProductView) => foodNamesMatch(item.name, product.name)) : [];
      return { ...item, productSuggestions: candidates.slice(0, 5).map((candidate) => ({ id: candidate.id, name: candidate.name, brand: candidate.brand, referenceQuantity: candidate.referenceQuantity, referenceUnit: candidate.referenceUnit, calories: candidate.calories, proteinG: candidate.proteinG, carbsG: candidate.carbsG, fatG: candidate.fatG, nutritionSource: candidate.nutritionSource })), selectedProductId: null, saveToLibrary: false, libraryName: item.name, libraryBrand: null };
    }) })) };
    const draft = draftSchema.safeParse(enriched);
    if (!draft.success) return { ok: false, error: { code: "PROVIDER", message: "The analysis was incomplete or invalid. Try describing fewer entries." } };
    const textDates = [...new Set(parsed.data.text.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [])];
    const validMentionedDate = textDates.find((mentioned) => calendarDateSchema.safeParse(mentioned).success);
    if (validMentionedDate) draft.data.mentionedDate = validMentionedDate;
    const differing = textDates.filter((mentioned) => mentioned !== parsed.data.date);
    if (differing.length && !draft.data.warnings.some((warning) => warning.includes(parsed.data.date))) {
      draft.data.warnings.push(selectedJournalDateWarning(differing, parsed.data.date));
    }
    return { ok: true, value: draft.data };
  } catch (error) {
    return { ok: false, error: { code: "PROVIDER", message: error instanceof ProviderError ? error.message : "The analysis could not be completed. Check AI_PROVIDER configuration." } };
  }
}

export async function approveQuickEntryAction(raw: unknown): Promise<QuickResult<{ mealCount: number; activityCount: number; productCount: number; templateSaved: boolean }>> {
  try { await requireOwner(); } catch { return { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to continue." } }; }
  const envelope = z.strictObject({ date: calendarDateSchema, draft: z.unknown(), saveTemplate: z.strictObject({ mealIndex: z.number().int().min(0).max(4), name: nameSchema }).nullable().optional() }).safeParse(raw);
  if (!envelope.success) return { ok: false, error: { code: "VALIDATION", message: "Invalid selected date or draft." } };
  const { date, draft } = envelope.data;
  if (JSON.stringify(draft)?.length > 30_000) return { ok: false, error: { code: "VALIDATION", message: "The draft is too large. Analyze a shorter description." } };
  try {
    const validatedDraft = draftSchema.safeParse(draft);
    if (!validatedDraft.success) return { ok: false, error: { code: "VALIDATION", message: "Review the draft fields before approving.", issues: serializeZodIssues(validatedDraft.error.issues) } };
    const mapped = mapDraftToCommands(validatedDraft.data, date, await localTimeZone());
    if (!mapped.ok) return { ok: false, error: { code: "VALIDATION", message: "Review and complete the highlighted draft fields before saving.", issues: mapped.issues } };
    const approval = envelope.data.saveTemplate ?? null;
    const foods: { mealIndex: number; itemIndex: number; name: string; brand: string | null; referenceQuantity: "100"; referenceUnit: "G" | "ML"; calories: string; proteinG: string; carbsG: string; fatG: string }[] = [];
    for (const [mealIndex, meal] of validatedDraft.data.meals.entries()) {
      for (const [itemIndex, item] of meal.items.entries()) {
        if (!item.saveToLibrary) continue;
        const reference = toReferenceNutrition(item.quantity, item.unit, item);
        if (!reference.ok) return { ok: false, error: { code: "VALIDATION", message: `${item.name}: ${reference.reason}` } };
        foods.push({ mealIndex, itemIndex, name: item.libraryName, brand: item.libraryBrand, ...reference.value });
      }
    }
    const saved = await journal.approveEntriesAtomically({ date, meals: mapped.meals, activities: mapped.activities, foods, saveTemplate: approval });
    if (!saved.ok) return { ok: false, error: { code: saved.error.code === "VALIDATION" ? "VALIDATION" : "DATABASE", message: saved.error.code === "DATABASE" ? "Approval failed. The transaction rolled back; no journal entries, products, or template were saved." : saved.error.message, issues: saved.error.issues } };
    revalidatePath(`/journal/${date}`);
    return { ok: true, value: { mealCount: saved.value.meals.length, activityCount: saved.value.activities.length, productCount: saved.value.productsSaved, templateSaved: saved.value.templateSaved } };
  } catch { return { ok: false, error: { code: "DATABASE", message: "The entries could not be saved. Nothing from this approval was committed." } }; }
}
