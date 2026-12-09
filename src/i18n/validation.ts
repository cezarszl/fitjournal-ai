import { copyText, type Locale } from "./shared";
import type { ValidationIssue } from "@/lib/validation/issue";

const fieldKeys: Record<string, string> = {
  name: "Food name", mealName: "Meal name", quantity: "Consumed quantity", unit: "Unit", calories: "Calories (kcal)",
  proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)", date: "Choose date", time: "Eating time (optional)",
  eatenAt: "Eating time (optional)", startTime: "Start time (optional)", durationMinutes: "Duration (minutes, optional)",
  distanceKm: "Distance (km, optional)", caloriesBurned: "Estimated calories burned (optional)", weightKg: "Body weight (kg)",
  email: "Email", password: "Password", referenceQuantity: "Reference quantity", brand: "Brand (optional)",
  dailyCalories: "Daily calories", dailyProteinG: "Daily protein", dailyCarbsG: "Daily carbohydrates",
  dailyFatG: "Daily fat", targetWeightKg: "Target body weight", weeklyRunningDistanceKm: "Weekly running distance",
  type: "Activity type", notes: "Notes (optional)", description: "Description", items: "Food items", meals: "Meals", activities: "Activities",
};

function valueFor(value: string | number | boolean | undefined, locale: Locale): string {
  if (typeof value !== "number") return String(value ?? "");
  return new Intl.NumberFormat(locale === "pl" ? "pl-PL" : locale === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 3 }).format(value);
}

export function validationFieldLabel(locale: Locale, path: string): string {
  const parts = path.split(".");
  const itemIndex = parts.findIndex((part) => /^\d+$/.test(part));
  const field = parts.at(-1) ?? "";
  const key = fieldKeys[field];
  const label = key ? copyText(locale, key) : copyText(locale, "Entry");
  if (itemIndex >= 0) {
    const index = Number(parts[itemIndex]) + 1;
    const parent = parts[itemIndex - 1];
    const productKey = parent === "items" ? "Item {index}" : parent === "meals" ? "Meal {index}" : "Activity {index}";
    return copyText(locale, productKey, { index });
  }
  return label;
}

export function validationMessage(locale: Locale, issue: ValidationIssue): string {
  const p = issue.params ?? {};
  const legacyCode = issue.message === "Value must be greater than zero" || issue.message === "Must be greater than zero" ? "positive"
    : issue.message?.startsWith("Use a decimal string with up to ") ? `decimal_precision_${issue.message.match(/(\d+) decimal/)?.[1] ?? "2"}`
    : undefined;
  const code = issue.code ?? legacyCode ?? "invalid_value";
  switch (code) {
    case "required": return copyText(locale, "Enter a value.");
    case "invalid_type": return copyText(locale, "Enter a valid value.");
    case "invalid_number": return copyText(locale, "Enter a valid number.");
    case "invalid_email": return copyText(locale, "Enter a valid email address.");
    case "invalid_date": return copyText(locale, "Enter a valid date.");
    case "invalid_time": return copyText(locale, "Enter a valid time.");
    case "positive": return copyText(locale, "Enter a value greater than zero.");
    case "invalid_selection": return copyText(locale, "Choose a valid option.");
    case "required_product_name": return copyText(locale, "Enter a product name.");
    case "decimal_precision_2": case "decimal_precision_3": case "decimal_precision_1":
      return copyText(locale, "Use a decimal value with no more than {precision} decimal places.", { precision: valueFor(p.precision ?? code.at(-1) ?? 2, locale) });
    case "min_length": return copyText(locale, "Enter at least {minimum} characters.", { minimum: valueFor(p.minimum, locale) });
    case "max_length": return copyText(locale, "Enter no more than {maximum} characters.", { maximum: valueFor(p.maximum, locale) });
    case "minimum": return copyText(locale, "The value is below the allowed minimum ({minimum}).", { minimum: valueFor(p.minimum, locale) });
    case "maximum": return copyText(locale, "The value is above the allowed maximum ({maximum}).", { maximum: valueFor(p.maximum, locale) });
    default: return copyText(locale, "Enter a valid value.");
  }
}

export function formatValidationIssue(locale: Locale, issue: ValidationIssue): string {
  const path = issue.path.split(".");
  const field = path.at(-1) ?? "";
  const fieldLabel = fieldKeys[field] ? copyText(locale, fieldKeys[field]) : copyText(locale, "Entry");
  const itemIndex = path.findIndex((part, index) => /^\d+$/.test(part) && path[index - 1] === "items");
  if (itemIndex >= 0 && path.at(-1) === "name" && (issue.code === "required" || issue.code === "min_length" || issue.message?.startsWith("Too small:"))) {
    return `${copyText(locale, "Product {index}", { index: Number(path[itemIndex]) + 1 })}: ${copyText(locale, "Enter a product name.")}`;
  }
  const message = validationMessage(locale, issue);
  if (itemIndex >= 0) return `${copyText(locale, "Item {index}", { index: Number(path[itemIndex]) + 1 })} · ${fieldLabel}: ${message}`;
  const index = path.findIndex((part) => /^\d+$/.test(part));
  if (index >= 0) {
    const category = path[index - 1] === "activities" ? "Activity {index}" : "Meal {index}";
    return `${copyText(locale, category, { index: Number(path[index]) + 1 })} · ${fieldLabel}: ${message}`;
  }
  return `${validationFieldLabel(locale, issue.path)}: ${message}`;
}

/** Localize legacy payloads without showing their arbitrary server message. */
export function safeActionError(locale: Locale, code: string, issues?: ValidationIssue[]): string {
  if (issues?.length) return copyText(locale, "Please correct the highlighted fields.");
  if (code === "UNAUTHORIZED") return copyText(locale, "Sign in to continue.");
  if (code === "CONFLICT") return copyText(locale, "Could not save changes.");
  return copyText(locale, "Could not save changes.");
}
