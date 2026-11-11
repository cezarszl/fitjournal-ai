// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import { StravaBrowser } from "./strava-browser";

const actions = vi.hoisted(() => ({ disconnectStravaAction: vi.fn(), importSelectedStravaActivitiesAction: vi.fn(), loadStravaActivitiesAction: vi.fn(), loadStravaDuplicateCandidatesAction: vi.fn(), syncNewStravaActivitiesAction: vi.fn(), refresh: vi.fn(), locale: "en" as "en" | "pl" }));
vi.mock("./actions", () => ({ disconnectStravaAction: actions.disconnectStravaAction, importSelectedStravaActivitiesAction: actions.importSelectedStravaActivitiesAction, loadStravaActivitiesAction: actions.loadStravaActivitiesAction, loadStravaDuplicateCandidatesAction: actions.loadStravaDuplicateCandidatesAction, syncNewStravaActivitiesAction: actions.syncNewStravaActivitiesAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: actions.refresh }) }));
vi.mock("next-intl", () => ({ useLocale: () => actions.locale }));
vi.mock("./sync-actions", () => ({ requestStravaSyncAction: vi.fn() }));

const activity = { id: "12345", name: "Morning run", type: "Run", startDate: "2026-05-03T08:00:00Z", berlinDate: "2026-05-03", berlinTime: "10:00", distanceKm: "5.25", movingTime: "30m 02s", elapsedTime: "32m 10s", pace: "5:43", elevationM: "21", supportedType: "RUN", importStatus: "NEW", possibleDuplicate: false } as const;
function renderLocale(locale: "en" | "pl", reviewDuplicateIds: string[] = []) {
  actions.locale = locale;
  return render(<LocaleProvider locale={locale}><StravaBrowser connected startDate="2026-11-12" reviewDuplicateIds={reviewDuplicateIds} /></LocaleProvider>);
}

describe("Strava activity discovery dashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    actions.loadStravaActivitiesAction.mockResolvedValue({ ok: true, activities: [activity], rateLimit: { cooldownUntil: null } });
    actions.importSelectedStravaActivitiesAction.mockResolvedValue({ ok: true, result: { imported: [activity.id], alreadyImported: [], restored: [], deleted: [], unsupported: [], possibleDuplicates: [], failed: [], cooldownUntil: null } });
    actions.loadStravaDuplicateCandidatesAction.mockResolvedValue({ ok: true, activities: [{ ...activity, possibleDuplicate: true }], failed: [], cooldownUntil: null });
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it.each(["en", "pl"] as const)("shows localized controls and an explicit import workflow in %s", async (locale) => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderLocale(locale);
    expect(screen.getByRole("heading", { name: locale === "pl" ? "Przeglądanie i synchronizacja aktywności" : "Activity discovery and sync" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: locale === "pl" ? "Odśwież aktywności" : "Refresh activities" }));
    expect(await screen.findByText("Morning run")).toBeTruthy();
    const importedStatus = screen.getByLabelText(locale === "pl" ? "Aktywności ze Stravy" : "Activities from Strava");
    expect(importedStatus.textContent).toContain(`Strava · ${locale === "pl" ? "Nowa" : "New"}`);
    await user.click(screen.getByRole("button", { name: locale === "pl" ? "Importuj aktywność" : "Import activity" }));
    expect(actions.importSelectedStravaActivitiesAction).toHaveBeenCalledWith([activity.id], [], []);
    await waitFor(() => expect(importedStatus.textContent).toContain(`Strava · ${locale === "pl" ? "Zaimportowana" : "Imported"}`));
  });

  it("loads automatic-sync duplicate candidates for explicit review", async () => {
    const user = userEvent.setup();
    renderLocale("en", [activity.id]);
    await user.click(screen.getByRole("button", { name: "Review 1 possible duplicates from automatic sync" }));
    expect(await screen.findByText("Morning run")).toBeTruthy();
    expect(screen.getByText("Strava · Possible duplicate")).toBeTruthy();
    expect(actions.loadStravaDuplicateCandidatesAction).toHaveBeenCalledWith([activity.id]);
  });
});
