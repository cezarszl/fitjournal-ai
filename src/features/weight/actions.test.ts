import { beforeEach, describe, expect, it, vi } from "vitest";

const { createWeight, updateWeight, deleteWeight, revalidatePath } = vi.hoisted(() => ({ createWeight: vi.fn(), updateWeight: vi.fn(), deleteWeight: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/features/journal/server", () => ({ journal: { createWeight, updateWeight, deleteWeight } }));
vi.mock("next/cache", () => ({ revalidatePath }));
import { deleteWeightAction, saveWeightAction } from "./actions";

const input = { date: "2026-07-08", weightKg: "72.50", notes: "" };

describe("weight Server Actions", () => {
  beforeEach(() => vi.clearAllMocks());
  it("creates and edits through the existing service", async () => {
    createWeight.mockResolvedValue({ ok: true, value: { date: input.date } });
    updateWeight.mockResolvedValue({ ok: true, value: { date: input.date } });
    expect((await saveWeightAction(input)).ok).toBe(true);
    expect(createWeight).toHaveBeenCalledWith({ date: input.date, weightKg: "72.50", notes: null });
    expect((await saveWeightAction({ ...input, id: "w1", weightKg: "72.40" })).ok).toBe(true);
    expect(updateWeight).toHaveBeenCalledWith({ id: "w1", date: input.date, weightKg: "72.40", notes: null });
    expect(revalidatePath).toHaveBeenCalledTimes(2);
  });
  it("propagates uniqueness and delete errors", async () => {
    createWeight.mockResolvedValue({ ok: false, error: { code: "CONFLICT", message: "An entry already exists for this date" } });
    expect(await saveWeightAction(input)).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(revalidatePath).not.toHaveBeenCalled();
    deleteWeight.mockResolvedValue({ ok: false, error: { code: "NOT_FOUND", message: "Weight entry not found" } });
    expect((await deleteWeightAction("missing", input.date)).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
