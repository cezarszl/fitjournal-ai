// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import { GoalsForm } from "./goals-form";

const { saveGoalsAction, localeState } = vi.hoisted(() => ({ saveGoalsAction: vi.fn(), localeState: { locale: "en" as "en" | "pl" } }));
vi.mock("./actions", () => ({ saveGoalsAction }));
vi.mock("next-intl", () => ({ useLocale: () => localeState.locale }));

const configured = { dailyCalories: "2100", dailyProteinG: null, dailyCarbsG: "260", dailyFatG: null, targetWeightKg: "72.5", weeklyRunningDistanceKm: null };
function renderLocale(locale: "en" | "pl") {
  localeState.locale = locale;
  return render(<LocaleProvider locale={locale}><GoalsForm initial={configured} /></LocaleProvider>);
}

describe("goals dashboard form", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it.each(["en", "pl"] as const)("shows optional targets in %s with localized labels", (locale) => {
    renderLocale(locale);
    expect((screen.getByLabelText(locale === "pl" ? "Kalorie dziennie (kcal)" : "Daily calories (kcal)") as HTMLInputElement).value).toBe("2100");
    expect((screen.getByLabelText(locale === "pl" ? "Docelowa masa ciała (kg)" : "Target body weight (kg)") as HTMLInputElement).value).toBe("72.5");
    expect(screen.getByRole("heading", { name: locale === "pl" ? "Cele żywieniowe" : "Nutrition targets" })).toBeTruthy();
    expect((screen.getByLabelText(locale === "pl" ? "Białko dziennie (g)" : "Daily protein (g)") as HTMLInputElement).value).toBe("");
    expect(screen.getAllByText(locale === "pl" ? "Opcjonalne · pozostaw puste, aby wyłączyć" : "Optional · leave blank to disable").length).toBe(6);
  });

  it("submits existing optional values and presents validation errors accessibly", async () => {
    const user = userEvent.setup();
    saveGoalsAction.mockResolvedValueOnce({ ok: true, value: configured }).mockResolvedValueOnce({ ok: false, error: { message: "Enter positive decimal targets or leave fields blank.", issues: [{ path: "dailyCalories", message: "Value must be greater than zero" }] } });
    renderLocale("en");
    await user.click(screen.getByRole("button", { name: "Save targets" }));
    expect((await screen.findByRole("status")).textContent).toContain("Goals saved.");
    expect(saveGoalsAction).toHaveBeenNthCalledWith(1, configured);
    await user.clear(screen.getByLabelText("Daily calories (kcal)"));
    await user.type(screen.getByLabelText("Daily calories (kcal)"), "0");
    await user.click(screen.getByRole("button", { name: "Save targets" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Enter a value greater than zero.");
  });
});
