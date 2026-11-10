// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EntryDraft } from "./draft-schema";

const { analyzeQuickEntryAction, approveQuickEntryAction, refresh } = vi.hoisted(() => ({ analyzeQuickEntryAction: vi.fn(), approveQuickEntryAction: vi.fn(), refresh: vi.fn() }));
vi.mock("./actions", () => ({ analyzeQuickEntryAction, approveQuickEntryAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { QuickEntry } from "./quick-entry";

const draft: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [{ name: "Rice", quantity: null, unit: "g", calories: null, proteinG: null, carbsG: null, fatG: null, isEstimate: false, assumption: null }] }], activities: [{ type: "RUN", time: null, durationMinutes: 30, distanceKm: "5", caloriesBurned: null, notes: null, energyIsEstimate: false, assumption: null }], assumptions: [], warnings: [], clarificationNeeds: ["Rice: complete values"], mentionedDate: null };

describe("quick-entry review UI", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  it("allows edits and removing a proposal, then protects approval from duplicate clicks", async () => {
    const user = userEvent.setup();
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: draft });
    let resolveApproval!: (value: unknown) => void;
    approveQuickEntryAction.mockImplementation(() => new Promise((resolve) => { resolveApproval = resolve; }));
    render(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate rice and ran 5 km");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Review draft")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove activity" }));
    await user.type(screen.getByLabelText("Consumed quantity"), "100");
    await user.type(screen.getByLabelText("Calories (kcal) · full quantity"), "130");
    await user.type(screen.getByLabelText("Protein (g) · full quantity"), "2.7");
    await user.type(screen.getByLabelText("Carbs (g) · full quantity"), "28");
    await user.type(screen.getByLabelText("Fat (g) · full quantity"), "0.3");
    const button = screen.getByRole("button", { name: "Approve and save 1 entries" });
    fireEvent.click(button); fireEvent.click(button);
    expect(approveQuickEntryAction).toHaveBeenCalledTimes(1);
    expect(approveQuickEntryAction).toHaveBeenCalledWith(expect.objectContaining({ draft: expect.objectContaining({ activities: [], meals: [expect.objectContaining({ items: [expect.objectContaining({ quantity: "100", calories: "130" })] })] }) }));
    resolveApproval({ ok: true, value: { mealCount: 1, activityCount: 0 } });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status").textContent).toContain("Saved 1 meal");
  });
  it("shows analysis errors without creating a draft", async () => {
    const user = userEvent.setup();
    analyzeQuickEntryAction.mockResolvedValue({ ok: false, error: { code: "PROVIDER", message: "Analysis unavailable" } });
    render(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate rice");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Analysis unavailable");
    expect(screen.queryByText("Review draft")).toBeNull();
  });
});
