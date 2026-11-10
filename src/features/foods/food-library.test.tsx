// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LocaleProvider } from "@/i18n/locale-provider";
import { FoodLibrary } from "./food-library";
import type { FoodProductView, MealTemplateView } from "./service";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("./actions", () => ({ createFoodProductAction: vi.fn(), createMealTemplateAction: vi.fn(), deleteFoodProductAction: vi.fn(), deleteMealTemplateAction: vi.fn(), updateFoodProductAction: vi.fn(), updateMealTemplateAction: vi.fn() }));

const products = [{ id: "food-1", userId: "local", name: "Oat drink with a deliberately long product name", brand: "Green Brand", referenceQuantity: "100", referenceUnit: "ML", calories: "42", proteinG: "1.2", carbsG: "6.8", fatG: "1.1", nutritionSource: "ESTIMATE", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }] as unknown as FoodProductView[];
const templates = [{ id: "template-1", userId: "local", name: "Breakfast bowl", description: null, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", items: [{ id: "item-1", templateId: "template-1", foodProductId: null, nutritionSource: "ESTIMATE", ingredientName: "Oats", quantity: "50", unit: "g", calories: "190", proteinG: "6", carbsG: "32", fatG: "3", isEstimate: true }] }] as unknown as MealTemplateView[];

describe("food library dashboard presentation", () => {
  afterEach(cleanup);

  it("distinguishes estimated products and displays the full reference nutrition and template snapshot", () => {
    render(<LocaleProvider locale="en"><FoodLibrary products={products} templates={templates} /></LocaleProvider>);
    expect(screen.getByText("Estimated values")).toBeTruthy();
    expect(screen.getByText("Reference amount")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText("Protein · g")).toBeTruthy();
    expect(screen.getByText("Breakfast bowl")).toBeTruthy();
    expect(screen.getByText("190 kcal")).toBeTruthy();
  });
});
