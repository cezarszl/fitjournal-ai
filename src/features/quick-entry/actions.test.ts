import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EntryDraft, ModelEntryDraft } from "./draft-schema";

const { analyze, approveEntriesAtomically, revalidatePath, findFoodMatches, getLocale, requireOwner } = vi.hoisted(() => ({ analyze: vi.fn(), approveEntriesAtomically: vi.fn(), revalidatePath: vi.fn(), findFoodMatches: vi.fn(async () => ({ ok: true, value: [] })), getLocale: vi.fn(async () => "en"), requireOwner: vi.fn(async () => ({ id: "owner" })) }));
vi.mock("./provider", () => ({ configuredProvider: () => ({ analyze }) }));
vi.mock("@/features/journal/server", () => ({ journal: { approveEntriesAtomically } }));
vi.mock("@/features/journal/local-time-zone", () => ({ localTimeZone: async () => "Europe/Berlin" }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next-intl/server", () => ({ getLocale }));
vi.mock("@/features/foods/server", () => ({ foodLibrary: { findExactMatches: findFoodMatches } }));
vi.mock("@/lib/auth-owner", () => ({ requireOwner }));
import { analyzeQuickEntryAction, approveQuickEntryAction } from "./actions";
import { localizeQuickEntryMessage, quickEntryMessage } from "./user-messages";

const modelItem = { name: "Rice", quantity: "100", unit: "g", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", isEstimate: true, assumption: null };
const item = { ...modelItem, productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Rice", libraryBrand: null };
const modelDraft: ModelEntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [modelItem] }], activities: [{ type: "RUN", time: null, durationMinutes: 30, distanceKm: "5", caloriesBurned: null, notes: null, energyIsEstimate: false, assumption: null }], assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };
const draft: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [item] }], activities: modelDraft.activities, assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };

describe("quick-entry actions", () => {
  beforeEach(() => { vi.clearAllMocks(); getLocale.mockResolvedValue("en"); findFoodMatches.mockResolvedValue({ ok: true, value: [] }); });
  it("blocks anonymous analysis before it can call the provider", async () => {
    requireOwner.mockRejectedValueOnce(new Error("Unauthorized"));
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice" });
    expect(result.ok).toBe(false);
    expect(analyze).not.toHaveBeenCalled();
  });
  it("analyzes without persisting any entries", async () => {
    analyze.mockResolvedValue(modelDraft);
    expect((await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice and ran 5 km" })).ok).toBe(true);
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("passes the server-selected Polish locale to the provider without affecting nutrition", async () => {
    getLocale.mockResolvedValue("pl");
    analyze.mockResolvedValue(modelDraft);
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Zjadłem 100 g ryżu" });
    expect(result.ok).toBe(true);
    expect(analyze).toHaveBeenCalledWith("Zjadłem 100 g ryżu", "2026-07-08", "pl");
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ calories: "130", proteinG: "2.7" }] }] } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("passes German as the provider response language", async () => {
    getLocale.mockResolvedValue("de");
    analyze.mockResolvedValue(modelDraft);
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ich habe 100 g Reis gegessen" });
    expect(result.ok).toBe(true);
    expect(analyze).toHaveBeenCalledWith("Ich habe 100 g Reis gegessen", "2026-07-08", "de");
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("returns localizable server validation errors and never calls the provider for invalid requests", async () => {
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "x" });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    if (!result.ok) {
      expect(result.error.issues?.[0]).toMatchObject({ path: "text", code: "min_length" });
      expect(localizeQuickEntryMessage("pl", result.error.message)).toContain("Wpisz opis o długości");
      expect(JSON.stringify(result.error.issues)).not.toContain("Too small:");
    }
    expect(analyze).not.toHaveBeenCalled();
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("keeps populated food nutrition estimates flagged in an editable draft", async () => {
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [{ ...modelItem, isEstimate: false }] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate 100 g rice" });
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ quantity: "100", calories: "130", isEstimate: true }] }] } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("shows an exact local product suggestion without selecting or persisting it", async () => {
    findFoodMatches.mockResolvedValue({ ok: true, value: [{ id: "food-1", name: "Rice", brand: "Local", referenceQuantity: "100", referenceUnit: "G", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", nutritionSource: "USER_LABEL", userId: "local", createdAt: "2026-01-01", updatedAt: "2026-01-01" }] } as never);
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [modelItem] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice" });
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ productSuggestions: [{ id: "food-1" }], selectedProductId: null }] }] } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("returns multiple conservatively normalized candidates for explicit choice", async () => {
    findFoodMatches.mockResolvedValue({ ok: true, value: [
      { id: "food-1", name: "RYŻ", brand: "Brand A", referenceQuantity: "100", referenceUnit: "G", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", nutritionSource: "USER_LABEL", userId: "local", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
      { id: "food-2", name: "Rice", brand: "Brand B", referenceQuantity: "100", referenceUnit: "G", calories: "140", proteinG: "3", carbsG: "29", fatG: "0.4", nutritionSource: "ESTIMATE", userId: "local", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
      { id: "food-3", name: "Rice pudding", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "90", proteinG: "2", carbsG: "15", fatG: "1", nutritionSource: "ESTIMATE", userId: "local", createdAt: "2026-01-01", updatedAt: "2026-01-01" },
    ] } as never);
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [{ ...modelItem, name: "ryż" }] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice" });
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ productSuggestions: [{ id: "food-1" }, { id: "food-2" }] }] }] } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("removes provider nutrition when the consumed amount is missing and asks for clarification", async () => {
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [{ ...modelItem, quantity: null, unit: null }] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate some rice" });
    expect(result).toMatchObject({
      ok: true,
      value: {
        meals: [{ items: [{ quantity: null, unit: null, calories: null, proteinG: null, carbsG: null, fatG: null }] }],
        clarificationNeeds: [quickEntryMessage.missingAmount],
      },
    });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("blocks oversized input before provider access", async () => {
    expect((await analyzeQuickEntryAction({ date: "2026-07-08", text: "x".repeat(2001) })).ok).toBe(false);
    expect(analyze).not.toHaveBeenCalled();
  });
  it("keeps the selected date and warns about explicit dates even if the provider omits them", async () => {
    analyze.mockResolvedValue(modelDraft);
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "On 2026-07-09 I ate rice" });
    expect(result).toMatchObject({ ok: true, value: { mentionedDate: "2026-07-09", warnings: [expect.stringContaining("2026-07-08")] } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("rejects an incomplete edited draft without persistence", async () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, quantity: null }] }] };
    expect((await approveQuickEntryAction({ date: "2026-07-08", draft: invalid })).ok).toBe(false);
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("rejects invalid estimated nutrition before persistence", async () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, calories: "-1" }] }] };
    expect((await approveQuickEntryAction({ date: "2026-07-08", draft: invalid })).ok).toBe(false);
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("sends all approved entries through one atomic service call", async () => {
    approveEntriesAtomically.mockResolvedValue({ ok: true, value: { meals: [{}], activities: [{}], productsSaved: 0, templateSaved: false } });
    expect(await approveQuickEntryAction({ date: "2026-07-08", draft })).toMatchObject({ ok: true, value: { mealCount: 1, activityCount: 1 } });
    expect(approveEntriesAtomically).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith("/journal/2026-07-08");
  });
  it("converts selected AI ingredient totals to per-100 g and passes the optional template in the same approval", async () => {
    approveEntriesAtomically.mockResolvedValue({ ok: true, value: { meals: [{}], activities: [], productsSaved: 1, templateSaved: true } });
    const saveDraft: EntryDraft = { ...draft, activities: [], meals: [{ ...draft.meals[0], items: [{ ...item, quantity: "250", calories: "250", proteinG: "20", carbsG: "30", fatG: "10", isEstimate: true, saveToLibrary: true, libraryName: "AI Rice", libraryBrand: "Test" }] }] };
    const result = await approveQuickEntryAction({ date: "2026-07-08", draft: saveDraft, saveTemplate: { mealIndex: 0, name: "AI lunch" } });
    expect(result).toMatchObject({ ok: true, value: { productCount: 1, templateSaved: true } });
    expect(approveEntriesAtomically).toHaveBeenCalledWith(expect.objectContaining({
      foods: [{ mealIndex: 0, itemIndex: 0, name: "AI Rice", brand: "Test", referenceQuantity: "100", referenceUnit: "G", calories: "100.00", proteinG: "8.00", carbsG: "12.00", fatG: "4.00" }],
      saveTemplate: { mealIndex: 0, name: "AI lunch" },
    }));
  });
  it("blocks saving an ingredient when its consumed unit cannot be converted", async () => {
    const saveDraft: EntryDraft = { ...draft, activities: [], meals: [{ ...draft.meals[0], items: [{ ...item, unit: "piece", saveToLibrary: true }] }] };
    const result = await approveQuickEntryAction({ date: "2026-07-08", draft: saveDraft });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION", message: expect.stringContaining("Only g/kg or ml/l") } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
  it("requires correction of missing nutrient totals before creating a library product", async () => {
    const saveDraft: EntryDraft = { ...draft, activities: [], meals: [{ ...draft.meals[0], items: [{ ...item, calories: null, saveToLibrary: true }] }] };
    const result = await approveQuickEntryAction({ date: "2026-07-08", draft: saveDraft });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(approveEntriesAtomically).not.toHaveBeenCalled();
  });
});
