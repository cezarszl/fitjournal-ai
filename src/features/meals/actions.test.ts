import { beforeEach, describe, expect, it, vi } from "vitest";

const { createMeal, updateMeal, deleteMeal, revalidatePath } = vi.hoisted(() => ({ createMeal: vi.fn(), updateMeal: vi.fn(), deleteMeal: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/features/journal/server", () => ({ journal: { createMeal, updateMeal, deleteMeal } }));
vi.mock("@/features/journal/local-time-zone", () => ({ localTimeZone: async () => "Europe/Berlin" }));
vi.mock("next/cache", () => ({ revalidatePath }));
import { deleteMealAction, saveMealAction } from "./actions";

const item = { name: "Oats", quantity: "100", unit: "g", calories: "123.45", proteinG: "4.56", carbsG: "21.01", fatG: "2.34", isEstimate: false };
const form = { date: "2026-07-08", name: "Breakfast", time: "08:30", notes: "", items: [item] };

describe("meal Server Actions", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  it("converts local eating time and delegates creation to the journal service", async () => {
    createMeal.mockResolvedValue({ ok: true, value: { date: form.date } });
    expect((await saveMealAction(form)).ok).toBe(true);
    expect(createMeal).toHaveBeenCalledWith(expect.objectContaining({ eatenAt: "2026-07-08T06:30:00.000Z", items: [item] }));
    expect(revalidatePath).toHaveBeenCalledWith("/journal/2026-07-08");
  });
  it("rejects malformed form input before persistence", async () => {
    const result = await saveMealAction({ ...form, date: "2026-02-30" });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(createMeal).not.toHaveBeenCalled();
  });
  it("updates through the shared service and refreshes journal data", async () => {
    updateMeal.mockResolvedValue({ ok: true, value: { date: form.date, totals: { calories: "123.45" } } });
    const result = await saveMealAction({ ...form, id: "meal-1" });
    expect(result).toMatchObject({ ok: true, value: { totals: { calories: "123.45" } } });
    expect(updateMeal).toHaveBeenCalledWith(expect.objectContaining({ id: "meal-1" }));
    expect(revalidatePath).toHaveBeenCalledWith("/journal/2026-07-08");
  });
  it("revalidates after deletion and returns errors without revalidation", async () => {
    deleteMeal.mockResolvedValueOnce({ ok: false, error: { code: "NOT_FOUND", message: "Meal not found" } }).mockResolvedValueOnce({ ok: true, value: { deleted: true } });
    expect((await deleteMealAction("missing", form.date)).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect((await deleteMealAction("meal-1", form.date)).ok).toBe(true);
    expect(revalidatePath).toHaveBeenCalledWith("/journal/2026-07-08");
  });
});
