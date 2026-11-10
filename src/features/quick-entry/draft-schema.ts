import { z } from "zod";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import { createMealSchema } from "@/features/meals/schema";
import { createActivitySchema } from "@/features/activities/schema";
import { wallTimeToInstant } from "@/lib/dates/calendar-date";

const modelProductSuggestionSchema = z.strictObject({
  id: z.string(), name: z.string(), brand: z.string().nullable(), referenceQuantity: z.string(), referenceUnit: z.enum(["G", "ML"]),
  calories: z.string(), proteinG: z.string(), carbsG: z.string(), fatG: z.string(), nutritionSource: z.enum(["USER_LABEL", "ESTIMATE"]),
});
const modelItemFields = {
  name: z.string(), quantity: z.string().nullable(), unit: z.string().nullable(),
  calories: z.string().nullable(), proteinG: z.string().nullable(), carbsG: z.string().nullable(), fatG: z.string().nullable(),
  isEstimate: z.boolean(), assumption: z.string().nullable(),
};
const modelMealFields = { name: z.string(), time: z.string().nullable(), notes: z.string().nullable() };
const modelActivitySchema = z.strictObject({
  type: z.enum(["RUN", "TENNIS", "GYM", "BODYWEIGHT"]), time: z.string().nullable(),
  durationMinutes: z.number().nullable(), distanceKm: z.string().nullable(), caloriesBurned: z.string().nullable(),
  notes: z.string().nullable(), energyIsEstimate: z.boolean(), assumption: z.string().nullable(),
});
const modelDraftTail = {
  activities: z.array(modelActivitySchema),
  assumptions: z.array(z.string()), warnings: z.array(z.string()), clarificationNeeds: z.array(z.string()),
  mentionedDate: z.string().nullable(),
};

// All keys are required for OpenAI Structured Outputs. Unknown facts use null.
export const modelDraftSchema = z.strictObject({
  meals: z.array(z.strictObject({
    ...modelMealFields,
    items: z.array(z.strictObject(modelItemFields)),
  })),
  ...modelDraftTail,
});
export type ModelEntryDraft = z.infer<typeof modelDraftSchema>;
const clientDraftSchema = z.strictObject({
  meals: z.array(z.strictObject({ ...modelMealFields, items: z.array(z.strictObject({
    ...modelItemFields,
    productSuggestions: z.array(modelProductSuggestionSchema).max(5),
    selectedProductId: z.string().nullable(),
    saveToLibrary: z.boolean(), libraryName: z.string().trim().min(1).max(120), libraryBrand: z.string().trim().max(120).nullable(),
  })) })),
  ...modelDraftTail,
});
export type EntryDraft = z.infer<typeof clientDraftSchema>;

/** Apply conservative nutrition rules to valid, untrusted provider output. */
export function prepareModelDraft(draft: ModelEntryDraft): EntryDraft {
  const clarificationNeeds = [...draft.clarificationNeeds];
  const meals = draft.meals.map((meal) => ({
    ...meal,
    items: meal.items.map((item) => {
      const amountKnown = Boolean(item.quantity?.trim() && item.unit?.trim());
      if (!amountKnown) {
        const hasNutrition = [item.calories, item.proteinG, item.carbsG, item.fatG].some((value) => value !== null && value.trim() !== "");
        const message = `${item.name}: add the consumed quantity and unit before nutrition can be estimated.`;
        if (!clarificationNeeds.includes(message)) clarificationNeeds.push(message);
        return { ...item, calories: null, proteinG: null, carbsG: null, fatG: null, isEstimate: false,
          productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: item.name, libraryBrand: null,
          assumption: hasNutrition ? "Nutrition was omitted because the consumed amount or unit is unknown." : item.assumption };
      }

      const hasNutrition = [item.calories, item.proteinG, item.carbsG, item.fatG].some((value) => value !== null && value.trim() !== "");
      return { ...item, isEstimate: hasNutrition ? true : item.isEstimate, productSuggestions: [], selectedProductId: null, saveToLibrary: false, libraryName: item.name, libraryBrand: null };
    }),
  }));
  return { ...draft, meals, clarificationNeeds };
}

export const draftSchema = clientDraftSchema.superRefine((draft, ctx) => {
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: "custom", path, message });
  if (draft.meals.length > 5) issue(["meals"], "Use at most five meals");
  if (draft.activities.length > 5) issue(["activities"], "Use at most five activities");
  for (const [i, meal] of draft.meals.entries()) {
    if (!meal.name.trim() || meal.name.length > 120) issue(["meals", i, "name"], "Enter a meal name up to 120 characters");
    if (meal.items.length === 0 || meal.items.length > 20) issue(["meals", i, "items"], "Use 1–20 food items");
    if (meal.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(meal.time)) issue(["meals", i, "time"], "Use HH:mm time");
    for (const [j, item] of meal.items.entries()) {
      if (!item.name.trim() || item.name.length > 120) issue(["meals", i, "items", j, "name"], "Enter a food name up to 120 characters");
      if (item.unit && item.unit.length > 30) issue(["meals", i, "items", j, "unit"], "Use a unit up to 30 characters");
      if (item.selectedProductId && !item.productSuggestions.some((product) => product.id === item.selectedProductId)) issue(["meals", i, "items", j, "selectedProductId"], "Confirm a suggested saved product before applying it");
      if (item.selectedProductId && item.saveToLibrary) issue(["meals", i, "items", j], "Choose an existing product or save a new product, not both");
      if ((!item.quantity?.trim() || !item.unit?.trim()) && [item.calories, item.proteinG, item.carbsG, item.fatG].some((value) => value !== null && value.trim() !== "")) {
        issue(["meals", i, "items", j], "Nutrition requires a known consumed quantity and unit");
      }
    }
  }
  for (const [i, activity] of draft.activities.entries()) {
    if (activity.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(activity.time)) issue(["activities", i, "time"], "Use HH:mm time");
  }
  if (draft.mentionedDate && !calendarDateSchema.safeParse(draft.mentionedDate).success) issue(["mentionedDate"], "Use YYYY-MM-DD for mentioned date");
  if ([...draft.assumptions, ...draft.warnings, ...draft.clarificationNeeds].length > 30) issue([], "Too many draft notes");
});

export function mapDraftToCommands(draft: EntryDraft, date: string, timeZone: string) {
  const checked = draftSchema.safeParse(draft);
  if (!checked.success) return { ok: false as const, issues: checked.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) };
  if (!calendarDateSchema.safeParse(date).success) return { ok: false as const, issues: [{ path: "date", message: "Invalid selected date" }] };
  const issues: { path: string; message: string }[] = [];
  const meals = draft.meals.map((meal, i) => {
    const time = meal.time ? wallTimeToInstant(date, meal.time, timeZone) : null;
    if (time && !time.ok) issues.push({ path: `meals.${i}.time`, message: time.message });
    const input = { date, name: meal.name, eatenAt: time?.ok ? time.instant : null, notes: meal.notes,
      items: meal.items.map((item, j) => {
        for (const field of ["quantity", "unit", "calories", "proteinG", "carbsG", "fatG"] as const) {
          if (item[field] === null || item[field]?.trim() === "") issues.push({ path: `meals.${i}.items.${j}.${field}`, message: "Enter a value before approval" });
        }
        if (item.unit && !["g", "kg", "ml", "l", "piece", "slice", "serving", "szt", "porcja"].includes(item.unit.toLowerCase())) issues.push({ path: `meals.${i}.items.${j}.unit`, message: "Choose a supported unit" });
        const selectedProduct = item.productSuggestions.find((product) => product.id === item.selectedProductId);
        return { name: item.name, quantity: item.quantity, unit: item.unit, calories: item.calories, proteinG: item.proteinG, carbsG: item.carbsG, fatG: item.fatG, isEstimate: item.isEstimate, foodProductId: item.selectedProductId, nutritionSource: selectedProduct?.nutritionSource ?? null };
      }) };
    const parsed = createMealSchema.safeParse(input);
    if (!parsed.success) issues.push(...parsed.error.issues.map((issue) => ({ path: `meals.${i}.${issue.path.join(".")}`, message: issue.message })));
    return parsed.success ? parsed.data : null;
  });
  const activities = draft.activities.map((activity, i) => {
    const time = activity.time ? wallTimeToInstant(date, activity.time, timeZone) : null;
    if (time && !time.ok) issues.push({ path: `activities.${i}.time`, message: time.message });
    const input = { date, type: activity.type, startedAt: time?.ok ? time.instant : null,
      durationMinutes: activity.durationMinutes, distanceKm: activity.type === "RUN" ? activity.distanceKm : null,
      caloriesBurned: activity.caloriesBurned, energyIsEstimate: activity.caloriesBurned !== null ? true : false,
      notes: activity.notes };
    const parsed = createActivitySchema.safeParse(input);
    if (!parsed.success) issues.push(...parsed.error.issues.map((issue) => ({ path: `activities.${i}.${issue.path.join(".")}`, message: issue.message })));
    return parsed.success ? parsed.data : null;
  });
  if (issues.length) return { ok: false as const, issues };
  if (meals.length + activities.length === 0) return { ok: false as const, issues: [{ path: "", message: "Select at least one entry" }] };
  return { ok: true as const, meals: meals.filter((meal): meal is NonNullable<typeof meal> => meal !== null), activities: activities.filter((activity): activity is NonNullable<typeof activity> => activity !== null) };
}
