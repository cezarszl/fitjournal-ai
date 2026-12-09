// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import type { WeightView } from "@/features/journal/service";

const { saveWeightAction, deleteWeightAction, refresh } = vi.hoisted(() => ({ saveWeightAction: vi.fn(), deleteWeightAction: vi.fn(), refresh: vi.fn() }));
vi.mock("./actions", () => ({ saveWeightAction, deleteWeightAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { WeightSection } from "./weight-section";

const weight: WeightView = { id: "w1", date: "2026-07-08", weightKg: "72.50", notes: null };
const props = { date: "2026-07-08", weight, history: [weight] };
const renderEn = (ui: React.ReactNode) => render(<LocaleProvider locale="en">{ui}</LocaleProvider>);

describe("weight UI", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  it("requires confirmation before delete and displays errors", async () => {
    const user = userEvent.setup();
    deleteWeightAction.mockResolvedValue({ ok: false, error: { code: "DATABASE", message: "Delete failed" } });
    renderEn(<WeightSection {...props} />);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteWeightAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete weight" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This request could not be completed."));
  });
  it("edits the selected entry and keeps a single edit control", async () => {
    const user = userEvent.setup();
    saveWeightAction.mockResolvedValue({ ok: true, value: { ...weight, weightKg: "72.40" } });
    renderEn(<WeightSection {...props} />);
    expect(screen.queryByRole("button", { name: "Record weight" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Edit weight" }));
    const input = screen.getByLabelText("Body weight (kg)");
    await user.clear(input); await user.type(input, "72.40");
    await user.click(screen.getByRole("button", { name: "Save weight" }));
    await waitFor(() => expect(saveWeightAction).toHaveBeenCalledWith(expect.objectContaining({ id: "w1", weightKg: "72.40" })));
    expect(refresh).toHaveBeenCalled();
  });
});
