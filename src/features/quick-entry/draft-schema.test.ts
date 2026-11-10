import { describe, expect, it } from "vitest";
import { draftSchema, mapDraftToCommands, prepareModelDraft, type EntryDraft } from "./draft-schema";
import { modelDraftSchema } from "./draft-schema";
import { zodTextFormat } from "openai/helpers/zod";
import { localizeQuickEntryMessage, quickEntryMessage } from "./user-messages";

const item = { name: "Rice", quantity: "150", unit: "g", calories: "195", proteinG: "4.05", carbsG: "42", fatG: "0.45", isEstimate: true, assumption: "Mock estimate", productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Rice", libraryBrand: null };
const draft: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [item] }], activities: [{ type: "RUN", time: "18:00", durationMinutes: 30, distanceKm: "5", caloriesBurned: null, notes: null, energyIsEstimate: false, assumption: null }], assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };

describe("quick-entry draft boundary", () => {
  it("produces a strict Structured Outputs format without making an API call", () => {
    const format = zodTextFormat(modelDraftSchema, "journal_draft");
    expect(format).toMatchObject({ type: "json_schema", name: "journal_draft", strict: true });
  });
  it("accepts multiple entries and maps full-quantity nutrition without multiplying", () => {
    expect(draftSchema.safeParse(draft).success).toBe(true);
    const mapped = mapDraftToCommands(draft, "2026-07-08", "Europe/Berlin");
    expect(mapped.ok).toBe(true);
    if (mapped.ok) {
      expect(mapped.meals[0].items[0].calories).toBe("195");
      expect(mapped.meals[0].items[0].quantity).toBe("150");
      expect(mapped.activities[0]).toMatchObject({ startedAt: "2026-07-08T16:00:00.000Z", caloriesBurned: null });
    }
  });
  it("keeps unknown nutrition editable but blocks approval until complete", () => {
    const missing = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, calories: null }] }] };
    expect(draftSchema.safeParse(missing).success).toBe(true);
    expect(mapDraftToCommands(missing, "2026-07-08", "Europe/Berlin")).toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ path: "meals.0.items.0.calories" })]) });
  });
  it("keeps known-quantity nutritional values as editable estimates for the full amount", () => {
    const modeled = prepareModelDraft({ ...draft, activities: [], meals: [{ ...draft.meals[0], items: [{ ...item, quantity: "120", unit: "g", calories: "106.80", proteinG: "1.32", carbsG: "27.36", fatG: "0.36", isEstimate: false }] }] });
    expect(draftSchema.safeParse(modeled).success).toBe(true);
    expect(modeled.meals[0].items[0]).toMatchObject({ quantity: "120", unit: "g", calories: "106.80", isEstimate: true });
    const mapped = mapDraftToCommands(modeled, "2026-07-08", "Europe/Berlin");
    expect(mapped.ok && mapped.meals[0].items[0]).toMatchObject({ quantity: "120", calories: "106.80", isEstimate: true });
  });
  it("clears nutrition and requests clarification when consumed amount or unit is missing", () => {
    const modeled = prepareModelDraft({ ...draft, activities: [], meals: [{ ...draft.meals[0], items: [{ ...item, quantity: null, unit: null, isEstimate: true }] }] });
    expect(modeled.meals[0].items[0]).toMatchObject({ quantity: null, unit: null, calories: null, proteinG: null, carbsG: null, fatG: null, isEstimate: false });
    expect(modeled.clarificationNeeds).toContain(quickEntryMessage.missingAmount);
    expect(localizeQuickEntryMessage("pl", modeled.clarificationNeeds[0])).toContain("spożytą ilość i jednostkę");
    expect(mapDraftToCommands(modeled, "2026-07-08", "Europe/Berlin").ok).toBe(false);
  });
  it("rejects unsupported units and invalid quantities at approval", () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, unit: "stone", quantity: "-2" }] }] };
    expect(draftSchema.safeParse(invalid).success).toBe(true);
    const mapped = mapDraftToCommands(invalid, "2026-07-08", "Europe/Berlin");
    expect(mapped.ok).toBe(false);
    if (!mapped.ok) expect(mapped.issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(["meals.0.items.0.unit", "meals.0.items.0.quantity"]));
  });
  it("keeps local food matches as suggestions until the user explicitly selects one", () => {
    const productSuggestion = { id: "food-1", name: "Rice", brand: "Label", referenceQuantity: "100", referenceUnit: "G" as const, calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", nutritionSource: "USER_LABEL" as const };
    const suggested = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, productSuggestions: [productSuggestion], selectedProductId: null }] }] };
    const notSelected = mapDraftToCommands(suggested, "2026-07-08", "Europe/Berlin");
    expect(notSelected.ok && notSelected.meals[0].items[0].foodProductId).toBeNull();
    const selected = { ...suggested, meals: [{ ...suggested.meals[0], items: [{ ...suggested.meals[0].items[0], selectedProductId: productSuggestion.id, calories: "195", proteinG: "4.05", carbsG: "42", fatG: "0.45" }] }] };
    const approved = mapDraftToCommands(selected, "2026-07-08", "Europe/Berlin");
    expect(approved.ok && approved.meals[0].items[0]).toMatchObject({ foodProductId: "food-1", nutritionSource: "USER_LABEL", calories: "195" });
  });
  it("rejects invalid times and excessive entry counts", () => {
    expect(mapDraftToCommands({ ...draft, meals: [{ ...draft.meals[0], time: "25:00" }] }, "2026-07-08", "Europe/Berlin").ok).toBe(false);
    expect(draftSchema.safeParse({ ...draft, meals: Array(6).fill(draft.meals[0]) }).success).toBe(false);
  });
});
