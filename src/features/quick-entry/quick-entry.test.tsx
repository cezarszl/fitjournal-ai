// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import type { Locale } from "@/i18n/shared";
import type { EntryDraft } from "./draft-schema";

const { analyzeQuickEntryAction, approveQuickEntryAction, refresh } = vi.hoisted(() => ({ analyzeQuickEntryAction: vi.fn(), approveQuickEntryAction: vi.fn(), refresh: vi.fn() }));
vi.mock("./actions", () => ({ analyzeQuickEntryAction, approveQuickEntryAction }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { QuickEntry } from "./quick-entry";

const draft: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [{ name: "Rice", quantity: null, unit: "g", calories: null, proteinG: null, carbsG: null, fatG: null, isEstimate: false, assumption: null, productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Rice", libraryBrand: null }] }], activities: [{ type: "RUN", time: null, durationMinutes: 30, distanceKm: "5", caloriesBurned: null, notes: null, energyIsEstimate: false, assumption: null }], assumptions: [], warnings: [], clarificationNeeds: ["Rice: complete values"], mentionedDate: null };
const renderLocale = (ui: React.ReactNode, locale: Locale = "en") => render(<LocaleProvider locale={locale}>{ui}</LocaleProvider>);
const renderEn = (ui: React.ReactNode) => renderLocale(ui, "en");

describe("quick-entry review UI", () => {
  beforeEach(() => vi.resetAllMocks());
  afterEach(cleanup);
  it("shows AI-estimated nutrition as editable and updates decimal-safe meal totals", async () => {
    const user = userEvent.setup();
    const estimated: EntryDraft = { meals: [{ name: "Meal", time: null, notes: null, items: [{ name: "Banana", quantity: "120", unit: "g", calories: "106.80", proteinG: "1.32", carbsG: "27.36", fatG: "0.36", isEstimate: true, assumption: "Assumes a raw medium banana; general composition estimate.", productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Banana", libraryBrand: null }] }], activities: [], assumptions: [], warnings: ["Nutrition is approximate; verify the variety and edible amount."], clarificationNeeds: [], mentionedDate: null };
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: estimated });
    renderEn(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate a banana, about 120 g");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Review draft")).toBeTruthy();
    expect((screen.getByLabelText("Nutrition estimate") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Calories (kcal) · full quantity") as HTMLInputElement).value).toBe("106.80");
    expect(screen.getByText(/Meal total: 106\.8 kcal · P 1\.32 g · C 27\.36 g · F 0\.36 g/)).toBeTruthy();
    await user.clear(screen.getByLabelText("Calories (kcal) · full quantity"));
    await user.type(screen.getByLabelText("Calories (kcal) · full quantity"), "120.5");
    expect(screen.getByText(/Meal total: 120\.5 kcal · P 1\.32 g · C 27\.36 g · F 0\.36 g/)).toBeTruthy();
    expect(approveQuickEntryAction).not.toHaveBeenCalled();
  });
  it("allows edits and removing a proposal, then protects approval from duplicate clicks", async () => {
    const user = userEvent.setup();
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: draft });
    let resolveApproval!: (value: unknown) => void;
    approveQuickEntryAction.mockImplementation(() => new Promise((resolve) => { resolveApproval = resolve; }));
    renderEn(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate rice and ran 5 km");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Review draft")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove activity" }));
    await user.type(screen.getByLabelText("Consumed quantity"), "100");
    await user.type(screen.getByLabelText("Calories (kcal) · full quantity"), "130");
    await user.type(screen.getByLabelText("Protein (g) · full quantity"), "2.7");
    await user.type(screen.getByLabelText("Carbs (g) · full quantity"), "28");
    await user.type(screen.getByLabelText("Fat (g) · full quantity"), "0.3");
    const button = screen.getByRole("button", { name: "Approve 1 entries" });
    fireEvent.click(button); fireEvent.click(button);
    expect(approveQuickEntryAction).toHaveBeenCalledTimes(1);
    expect(approveQuickEntryAction).toHaveBeenCalledWith(expect.objectContaining({ draft: expect.objectContaining({ activities: [], meals: [expect.objectContaining({ items: [expect.objectContaining({ quantity: "100", calories: "130" })] })] }) }));
    resolveApproval({ ok: true, value: { mealCount: 1, activityCount: 0, productCount: 0, templateSaved: false } });
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status").textContent).toContain("Saved 1 meal");
  });
  it("shows analysis errors without creating a draft", async () => {
    const user = userEvent.setup();
    analyzeQuickEntryAction.mockResolvedValue({ ok: false, error: { code: "PROVIDER", message: "Analysis unavailable" } });
    renderEn(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate rice");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Analysis failed. Check your connection and try again.");
    expect(screen.queryByText("Review draft")).toBeNull();
  });
  it.each([
    ["en", "No completed meals or physical activities were detected in the provided journal text.", "Please provide meal or activity entries"],
    ["pl", "W podanym opisie nie wykryto ukończonego posiłku ani aktywności fizycznej.", "Podaj posiłek"],
    ["de", "Es wurden keine abgeschlossenen Mahlzeiten oder Aktivitäten erkannt.", "Bitte gib Mahlzeiten"],
  ] as const)("localizes deterministic no-entry feedback for ddd in %s", async (locale, warningText, clarificationText) => {
    const user = userEvent.setup();
    const empty: EntryDraft = { meals: [], activities: [], assumptions: [], warnings: ["[[fitjournal.quick-entry:no-entries]]"], clarificationNeeds: ["[[fitjournal.quick-entry:provide-details]]"], mentionedDate: null };
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: empty });
    renderLocale(<QuickEntry date="2026-07-08" />, locale);
    await user.type(screen.getByLabelText(locale === "pl" ? "Co udało Ci się zjeść lub zrobić?" : locale === "de" ? "Was hast du gegessen oder gemacht?" : "What did you eat or do?"), "ddd");
    await user.click(screen.getByRole("button", { name: locale === "pl" ? "Analizuj" : locale === "de" ? "Analysieren" : "Analyze" }));
    expect(await screen.findByText(warningText)).toBeTruthy();
    expect(screen.getByText(clarificationText, { exact: false })).toBeTruthy();
    expect(approveQuickEntryAction).not.toHaveBeenCalled();
  });
  it("keeps an editable draft when the locale changes and localizes its application messages", async () => {
    const user = userEvent.setup();
    const estimated: EntryDraft = { meals: [{ name: "Lunch", time: null, notes: null, items: [{ name: "Rice", quantity: "100", unit: "g", calories: "130", proteinG: "2.7", carbsG: "28", fatG: "0.3", isEstimate: true, assumption: "[[fitjournal.quick-entry:estimate-assumption]]", productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Rice", libraryBrand: null }] }], activities: [], assumptions: ["Rice: [[fitjournal.quick-entry:estimate-assumption]]"], warnings: [], clarificationNeeds: [], mentionedDate: null };
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: estimated });
    const ui = <QuickEntry date="2026-07-08" />;
    const view = renderLocale(ui, "en");
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate 100 g rice");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Estimated using general food composition values per 100 g; verify the product and preparation.")).toBeTruthy();
    view.rerender(<LocaleProvider locale="pl">{ui}</LocaleProvider>);
    expect(screen.getByText("Szacunek na podstawie ogólnych wartości dla 100 g; sprawdź konkretny produkt i sposób przygotowania.")).toBeTruthy();
    expect(screen.getByText("Część objaśnień wersji roboczej powstała w języku angielskim. Nadal możesz edytować tę wersję roboczą.")).toBeTruthy();
    expect((screen.getByLabelText("Nazwa produktu") as HTMLInputElement).value).toBe("Rice");
  });
  it("keeps the current editable draft visible if a replacement analysis fails", async () => {
    const user = userEvent.setup();
    analyzeQuickEntryAction.mockResolvedValueOnce({ ok: true, value: draft }).mockResolvedValueOnce({ ok: false, error: { code: "PROVIDER", message: "Temporary analysis error" } });
    renderEn(<QuickEntry date="2026-07-08" />);
    const input = screen.getByLabelText("What did you eat or do?");
    await user.type(input, "Ate rice and ran 5 km");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Review draft")).toBeTruthy();
    await waitFor(() => expect(input.hasAttribute("disabled")).toBe(false));
    await user.clear(input);
    await user.type(input, "Tennis for an hour");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Analysis failed. Check your connection and try again.");
    expect(screen.getByText("Review draft")).toBeTruthy();
    expect((screen.getByLabelText("Food name") as HTMLInputElement).value).toBe("Rice");
    expect(approveQuickEntryAction).not.toHaveBeenCalled();
  });
  it("previews an AI estimate as a library product and includes an opted-in template only on approval", async () => {
    const user = userEvent.setup();
    const estimated: EntryDraft = { ...draft, activities: [], meals: [{ name: "Lunch", time: null, notes: null, items: [{ name: "Rice", quantity: "250", unit: "g", calories: "250", proteinG: "20", carbsG: "30", fatG: "10", isEstimate: true, assumption: null, productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: "Rice", libraryBrand: null }] }] };
    analyzeQuickEntryAction.mockResolvedValue({ ok: true, value: estimated });
    approveQuickEntryAction.mockResolvedValue({ ok: true, value: { mealCount: 1, activityCount: 0, productCount: 1, templateSaved: true } });
    renderEn(<QuickEntry date="2026-07-08" />);
    await user.type(screen.getByLabelText("What did you eat or do?"), "Ate 250 g rice");
    await user.click(screen.getByRole("button", { name: "Analyze" }));
    expect(await screen.findByText("Review draft")).toBeTruthy();
    await user.click(screen.getByLabelText("Save this ingredient to Food Library as an estimate"));
    expect(screen.getByText(/ESTIMATE per 100 g: 100.00 kcal/)).toBeTruthy();
    expect(approveQuickEntryAction).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText("Meal to save"), "0");
    expect((screen.getByLabelText("Template name") as HTMLInputElement).value).toBe("Lunch");
    await user.click(screen.getByRole("button", { name: /Approve 1 entries and save selected foods/ }));
    expect(approveQuickEntryAction).toHaveBeenCalledWith(expect.objectContaining({
      saveTemplate: { mealIndex: 0, name: "Lunch" },
      draft: expect.objectContaining({ meals: [expect.objectContaining({ items: [expect.objectContaining({ saveToLibrary: true, libraryName: "Rice" })] })] }),
    }));
    expect((await screen.findByRole("status")).textContent).toContain("1 food product");
  });
});
