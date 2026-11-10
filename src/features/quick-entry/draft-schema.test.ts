import { describe, expect, it } from "vitest";
import { draftSchema, mapDraftToCommands, type EntryDraft } from "./draft-schema";
import { modelDraftSchema } from "./draft-schema";
import { zodTextFormat } from "openai/helpers/zod";

const item = { name: "Rice", quantity: "150", unit: "g", calories: "195", proteinG: "4.05", carbsG: "42", fatG: "0.45", isEstimate: true, assumption: "Mock estimate" };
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
  it("rejects unsupported units and invalid quantities at approval", () => {
    const invalid = { ...draft, meals: [{ ...draft.meals[0], items: [{ ...item, unit: "stone", quantity: "-2" }] }] };
    expect(draftSchema.safeParse(invalid).success).toBe(true);
    const mapped = mapDraftToCommands(invalid, "2026-07-08", "Europe/Berlin");
    expect(mapped.ok).toBe(false);
    if (!mapped.ok) expect(mapped.issues.map((issue) => issue.path)).toEqual(expect.arrayContaining(["meals.0.items.0.unit", "meals.0.items.0.quantity"]));
  });
  it("rejects invalid times and excessive entry counts", () => {
    expect(mapDraftToCommands({ ...draft, meals: [{ ...draft.meals[0], time: "25:00" }] }, "2026-07-08", "Europe/Berlin").ok).toBe(false);
    expect(draftSchema.safeParse({ ...draft, meals: Array(6).fill(draft.meals[0]) }).success).toBe(false);
  });
});
