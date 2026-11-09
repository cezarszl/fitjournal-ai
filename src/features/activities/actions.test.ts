import { beforeEach, describe, expect, it, vi } from "vitest";

const { createActivity, updateActivity, deleteActivity, revalidatePath } = vi.hoisted(() => ({ createActivity: vi.fn(), updateActivity: vi.fn(), deleteActivity: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/features/journal/server", () => ({ journal: { createActivity, updateActivity, deleteActivity } }));
vi.mock("@/features/journal/local-time-zone", () => ({ localTimeZone: async () => "Europe/Berlin" }));
vi.mock("next/cache", () => ({ revalidatePath }));
import { deleteActivityAction, saveActivityAction } from "./actions";

const input = { date: "2026-07-08", type: "RUN", startTime: "08:30", durationMinutes: "30", distanceKm: "5", caloriesBurned: "", notes: "" };

describe("activity Server Actions", () => {
  beforeEach(() => vi.clearAllMocks());
  it("creates and edits through the existing journal service", async () => {
    createActivity.mockResolvedValue({ ok: true, value: { date: input.date } });
    updateActivity.mockResolvedValue({ ok: true, value: { date: input.date } });
    expect((await saveActivityAction(input)).ok).toBe(true);
    expect(createActivity).toHaveBeenCalledWith(expect.objectContaining({ startedAt: "2026-07-08T06:30:00.000Z", caloriesBurned: null, energyIsEstimate: false }));
    expect((await saveActivityAction({ ...input, id: "a1", type: "TENNIS" })).ok).toBe(true);
    expect(updateActivity).toHaveBeenCalledWith(expect.objectContaining({ id: "a1", distanceKm: null }));
    expect(revalidatePath).toHaveBeenCalledTimes(2);
  });
  it("returns validation and database errors without revalidation", async () => {
    expect((await saveActivityAction({ ...input, distanceKm: "-1" })).ok).toBe(false);
    expect(createActivity).not.toHaveBeenCalled();
    deleteActivity.mockResolvedValue({ ok: false, error: { code: "NOT_FOUND", message: "Activity not found" } });
    expect((await deleteActivityAction("missing", input.date)).ok).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
