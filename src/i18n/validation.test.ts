import { describe, expect, it } from "vitest";
import { createMealSchema } from "@/features/meals/schema";
import { serializeZodIssues } from "@/lib/validation/issue";
import { formatValidationIssue } from "./validation";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";
import { calendarDateSchema } from "@/lib/dates/calendar-date";

describe("localized structured validation", () => {
  it("serializes nested meal errors without exposing Zod prose or internal field keys", () => {
    const result = createMealSchema.safeParse({
      date: "2026-11-12", name: "Lunch", eatenAt: null, notes: null,
      items: [{ name: "", quantity: "1.2345", unit: "g", calories: "10", proteinG: "1.234", carbsG: "2", fatG: "0", isEstimate: false }],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    const issues = serializeZodIssues(result.error.issues);
    const emptyName = issues.find((issue) => issue.path === "items.0.name");
    const quantity = issues.find((issue) => issue.path === "items.0.quantity");
    const protein = issues.find((issue) => issue.path === "items.0.proteinG");
    expect(["required", "min_length"]).toContain(emptyName?.code);
    expect(formatValidationIssue("pl", emptyName!)).toBe("Produkt 1: Podaj nazwę produktu.");
    expect(formatValidationIssue("de", emptyName!)).toBe("Produkt 1: Bitte gib einen Produktnamen ein.");
    expect(formatValidationIssue("en", emptyName!)).toBe("Product 1: Enter a product name.");
    expect(formatValidationIssue("de", quantity!)).toContain("Nachkommastellen");
    expect(formatValidationIssue("pl", protein!)).toContain("miejscami po przecinku");
    for (const locale of ["pl", "en", "de"] as const) {
      const visible = issues.map((issue) => formatValidationIssue(locale, issue)).join(" ");
      expect(visible).not.toContain("proteinG");
      expect(visible).not.toContain("Too small:");
      expect(visible).not.toContain("Use a decimal string");
    }
  });

  it("normalizes German comma decimals without changing other locale inputs", () => {
    expect(normalizeDecimalInput("12,50", "de")).toBe("12.50");
    expect(normalizeDecimalInput("12.50", "de")).toBe("12.50");
    expect(normalizeDecimalInput("12,50", "en")).toBe("12,50");
  });

  it("uses current locale to render the same serialized issue after language switching", () => {
    const issue = { path: "items.0.proteinG", code: "decimal_precision_2", params: { precision: 2 } };
    expect(formatValidationIssue("pl", issue)).toContain("miejscami po przecinku");
    expect(formatValidationIssue("en", issue)).toContain("decimal places");
    expect(formatValidationIssue("de", issue)).toContain("Nachkommastellen");
  });

  it("maps invalid calendar dates to a stable, locale-safe issue", () => {
    const parsed = calendarDateSchema.safeParse("2026-02-30");
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const issue = serializeZodIssues(parsed.error.issues, "date")[0];
    expect(issue).toMatchObject({ path: "date", code: "invalid_date" });
    expect(formatValidationIssue("de", issue)).toContain("gültiges Datum");
  });
});
