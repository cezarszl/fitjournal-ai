// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import type { ActivityView } from "@/features/journal/service";

const { saveActivityAction, deleteActivityAction, refresh } = vi.hoisted(() => ({ saveActivityAction: vi.fn(), deleteActivityAction: vi.fn(), refresh: vi.fn() }));
vi.mock("./actions", () => ({ saveActivityAction, deleteActivityAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { ActivityList } from "./activity-list";

const activity: ActivityView = { id: "a1", date: "2026-07-08", type: "RUN", startedAt: null, durationMinutes: 30, durationSeconds: null, elapsedDurationSeconds: null, distanceKm: "5", elevationGainM: null, caloriesBurned: null, energyIsEstimate: false, notes: null, source: "MANUAL", externalActivityId: null, sourceName: null };
const props = { date: "2026-07-08", timeZone: "Europe/Berlin", activities: [activity] };
const renderEn = (ui: React.ReactNode) => render(<LocaleProvider locale="en">{ui}</LocaleProvider>);

describe("activity UI", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  it("shows derived pace and requires confirmation before delete", async () => {
    const user = userEvent.setup();
    deleteActivityAction.mockResolvedValue({ ok: false, error: { code: "DATABASE", message: "Delete failed" } });
    renderEn(<ActivityList {...props} />);
    expect(screen.getByText(/6:00 min\/km/)).toBeTruthy();
    expect(screen.getByText("Energy not recorded")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteActivityAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteActivityAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete activity" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This request could not be completed."));
  });
  it("shows a validation error for zero duration before calling the server", async () => {
    const user = userEvent.setup();
    renderEn(<ActivityList {...props} />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const duration = screen.getByLabelText("Duration (minutes, optional)");
    await user.clear(duration); await user.type(duration, "0");
    await user.click(screen.getByRole("button", { name: "Save activity" }));
    expect(saveActivityAction).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("Duration (minutes, optional)");
  });
});
