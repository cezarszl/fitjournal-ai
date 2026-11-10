import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EntryDraft, ModelEntryDraft } from "./draft-schema";

const { analyze, createEntriesAtomically, revalidatePath, findFoodMatches } = vi.hoisted(() => ({ analyze: vi.fn(), createEntriesAtomically: vi.fn(), revalidatePath: vi.fn(), findFoodMatches: vi.fn(async () => ({ ok: true, value: [] })) }));
vi.mock("./provider", () => ({ configuredProvider: () => ({ analyze }) }));
vi.mock("@/features/journal/server", () => ({ journal: { createEntriesAtomically } }));
vi.mock("@/features/journal/local-time-zone", () => ({ localTimeZone: async () => "Europe/Berlin" }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/features/foods/server", () => ({ foodLibrary: { findExactMatches: findFoodMatches } }));
import { analyzeQuickEntryAction, approveQuickEntryAction } from "./actions";

const modelItem = { name: "Rice", quantity: "100", unit: "g", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", isEstimate: true, assumption: null };
const item = { ...modelItem, productSuggestion: null, selectedProductId: null };
const modelDraft: ModelEntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [modelItem] }], activities: [{ type: "RUN", time: null, durationMinutes: 30, distanceKm: "5", caloriesBurned: null, notes: null, energyIsEstimate: false, assumption: null }], assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };
const draft: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [item] }], activities: modelDraft.activities, assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };

describe("quick-entry actions", () => {
  beforeEach(() => { vi.clearAllMocks(); findFoodMatches.mockResolvedValue({ ok: true, value: [] }); });
  it("analyzes without persisting any entries", async () => {
    analyze.mockResolvedValue(modelDraft);
    expect((await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice and ran 5 km" })).ok).toBe(true);
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("keeps populated food nutrition estimates flagged in an editable draft", async () => {
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [{ ...modelItem, isEstimate: false }] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate 100 g rice" });
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ quantity: "100", calories: "130", isEstimate: true }] }] } });
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("shows an exact local product suggestion without selecting or persisting it", async () => {
    findFoodMatches.mockResolvedValue({ ok: true, value: [{ id: "food-1", name: "Rice", brand: "Local", referenceQuantity: "100", referenceUnit: "G", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", nutritionSource: "USER_LABEL", userId: "local", createdAt: "2026-01-01", updatedAt: "2026-01-01" }] } as never);
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [modelItem] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate rice" });
    expect(result).toMatchObject({ ok: true, value: { meals: [{ items: [{ productSuggestion: { id: "food-1" }, selectedProductId: null }] }] } });
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("removes provider nutrition when the consumed amount is missing and asks for clarification", async () => {
    analyze.mockResolvedValue({ ...modelDraft, activities: [], meals: [{ ...modelDraft.meals[0], items: [{ ...modelItem, quantity: null, unit: null }] }] });
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "Ate some rice" });
    expect(result).toMatchObject({
      ok: true,
      value: {
        meals: [{ items: [{ quantity: null, unit: null, calories: null, proteinG: null, carbsG: null, fatG: null }] }],
        clarificationNeeds: [expect.stringContaining("quantity and unit")],
      },
    });
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("blocks oversized input before provider access", async () => {
    expect((await analyzeQuickEntryAction({ date: "2026-07-08", text: "x".repeat(2001) })).ok).toBe(false);
    expect(analyze).not.toHaveBeenCalled();
  });
  it("keeps the selected date and warns about explicit dates even if the provider omits them", async () => {
    analyze.mockResolvedValue(modelDraft);
    const result = await analyzeQuickEntryAction({ date: "2026-07-08", text: "On 2026-07-09 I ate rice" });
    expect(result).toMatchObject({ ok: true, value: { mentionedDate: "2026-07-09", warnings: [expect.stringContaining("2026-07-08")] } });
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("rejects an incomplete edited draft without persistence", async () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, quantity: null }] }] };
    expect((await approveQuickEntryAction({ date: "2026-07-08", draft: invalid })).ok).toBe(false);
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("rejects invalid estimated nutrition before persistence", async () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, calories: "-1" }] }] };
    expect((await approveQuickEntryAction({ date: "2026-07-08", draft: invalid })).ok).toBe(false);
    expect(createEntriesAtomically).not.toHaveBeenCalled();
  });
  it("sends all approved entries through one atomic service call", async () => {
    createEntriesAtomically.mockResolvedValue({ ok: true, value: { meals: [{}], activities: [{}] } });
    expect(await approveQuickEntryAction({ date: "2026-07-08", draft })).toMatchObject({ ok: true, value: { mealCount: 1, activityCount: 1 } });
    expect(createEntriesAtomically).toHaveBeenCalledTimes(1);
    expect(revalidatePath).toHaveBeenCalledWith("/journal/2026-07-08");
  });
});
