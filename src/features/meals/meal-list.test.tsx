// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider } from "@/i18n/locale-provider";
import type { MealView } from "@/features/journal/service";

const { saveMealAction, deleteMealAction, refresh } = vi.hoisted(() => ({ saveMealAction: vi.fn(), deleteMealAction: vi.fn(), refresh: vi.fn() }));
vi.mock("./actions", () => ({ saveMealAction, deleteMealAction }));
vi.mock("@/features/foods/actions", () => ({ saveMealAsTemplateAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
import { MealList } from "./meal-list";

const meal: MealView = { id: "m1", date: "2026-07-08", name: "Lunch", eatenAt: null, notes: null, items: [{ id: "i1", name: "Rice", quantity: "100", unit: "g", calories: "100", proteinG: "2", carbsG: "20", fatG: "1", isEstimate: false, foodProductId: null, nutritionSource: null }], totals: { calories: "100", proteinG: "2", carbsG: "20", fatG: "1" } };
const props = { date: "2026-07-08", timeZone: "Europe/Berlin", meals: [meal] };
const renderEn = (ui: React.ReactNode) => render(<LocaleProvider locale="en">{ui}</LocaleProvider>);

describe("meal UI", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);
  it("requires confirmation before deleting and displays deletion errors", async () => {
    const user = userEvent.setup();
    deleteMealAction.mockResolvedValue({ ok: false, error: { code: "DATABASE", message: "Delete failed" } });
    renderEn(<MealList {...props} />);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteMealAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteMealAction).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete meal" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("This request could not be completed."));
  });
  it("blocks invalid quantity and shows updated totals after a successful edit", async () => {
    const user = userEvent.setup();
    renderEn(<MealList {...props} />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const quantity = screen.getByLabelText("Consumed quantity");
    await user.clear(quantity); await user.type(quantity, "-2");
    await user.click(screen.getByRole("button", { name: "Save meal" }));
    expect(saveMealAction).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toContain("Consumed quantity");
    expect(quantity.getAttribute("aria-invalid")).toBe("true");
    expect(quantity.getAttribute("aria-describedby")).toBeTruthy();
    await user.clear(quantity); await user.type(quantity, "2");
    await user.clear(screen.getByLabelText("Calories (kcal)")); await user.type(screen.getByLabelText("Calories (kcal)"), "123.45");
    expect(screen.getByText(/Meal total: 123\.45 kcal/)).toBeTruthy();
    saveMealAction.mockResolvedValue({ ok: true, value: { ...meal, totals: { ...meal.totals, calories: "123.45" } } });
    await user.click(screen.getByRole("button", { name: "Save meal" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.getByRole("status").textContent).toContain("Meal saved");
  });
});
