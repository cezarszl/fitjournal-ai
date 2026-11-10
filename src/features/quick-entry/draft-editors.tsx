"use client";

import { useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { activityLabels } from "@/features/activities/labels";
import { mealNutritionTotals } from "@/lib/nutrition/totals";
import { nutrientSchema } from "@/lib/validation/fields";
import type { EntryDraft } from "./draft-schema";
import { calculateProductNutrition } from "@/lib/nutrition/product-calculator";
import { toReferenceNutrition } from "@/features/foods/reference-calculator";
import { useCopy } from "@/i18n/copy";
import type { Locale } from "@/i18n/shared";
import { appliedProductAssumption, localizeQuickEntryMessage } from "./user-messages";
import { LocaleContext } from "@/i18n/copy";

type Meal = EntryDraft["meals"][number];
type Item = Meal["items"][number];
type Activity = EntryDraft["activities"][number];
const nutrientFields = ["calories", "proteinG", "carbsG", "fatG"] as const;
const nutrientLabels = { calories: "Calories (kcal)", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)" };

export function DraftMealEditor({ meal, index, onChange, onRemove }: { meal: Meal; index: number; onChange: (meal: Meal) => void; onRemove: () => void }) {
  const t = useCopy();
  const locale: Locale = useContext(LocaleContext);
  const [productError, setProductError] = useState("");
  const update = (field: "name" | "time" | "notes", value: string | null) => onChange({ ...meal, [field]: value });
  const updateItem = (itemIndex: number, field: keyof Item, value: string | boolean | null) => onChange({ ...meal, items: meal.items.map((item, i) => {
    if (i !== itemIndex) return item;
    const next = { ...item, [field]: value } as Item;
    const selectedProduct = next.productSuggestions.find((product) => product.id === next.selectedProductId);
    if ((field === "quantity" || field === "unit") && selectedProduct) {
      const calculation = calculateProductNutrition(selectedProduct, next.quantity ?? "", next.unit ?? "");
      if (calculation.ok) { setProductError(""); return { ...next, ...calculation.value }; }
      setProductError(t("The saved product uses a different unit family. Choose g/kg or ml/l to use its values, or enter totals manually."));
      return { ...next, calories: null, proteinG: null, carbsG: null, fatG: null };
    }
    if (next.saveToLibrary && !toReferenceNutrition(next.quantity, next.unit, next).ok) return { ...next, saveToLibrary: false };
    return next;
  }) });
  const applyProduct = (itemIndex: number, productId: string) => {
    const item = meal.items[itemIndex]; const product = item.productSuggestions.find((candidate) => candidate.id === productId);
    if (!product) return;
    const calculation = calculateProductNutrition(product, item.quantity ?? "", item.unit ?? "");
    if (!calculation.ok) { setProductError(t("The product reference and consumed unit are incompatible. Change the unit or enter the full-quantity nutrient totals manually.")); return; }
    setProductError("");
    onChange({ ...meal, items: meal.items.map((current, i) => i === itemIndex ? { ...current, ...calculation.value, selectedProductId: product.id, saveToLibrary: false, isEstimate: product.nutritionSource === "ESTIMATE", assumption: appliedProductAssumption(product.name, product.referenceQuantity, product.referenceUnit === "G" ? "g" : "ml") } : current) });
  };
  const ready = meal.items.every((item) => nutrientFields.every((field) => item[field] !== null && nutrientSchema.safeParse(item[field]).success));
  const totals = ready ? mealNutritionTotals(meal.items.map((item) => ({ calories: item.calories!, proteinG: item.proteinG!, carbsG: item.carbsG!, fatG: item.fatG! }))) : null;
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>{t("Meal {index}", { index: index + 1 })}</CardTitle><Button type="button" size="sm" variant="outline" onClick={onRemove}>{t("Remove meal")}</Button></CardHeader><CardContent className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-name`}>{t("Meal name")}</Label><Input id={`draft-meal-${index}-name`} value={meal.name} onChange={(e) => update("name", e.target.value)} /></div><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-time`}>{t("Eating time (optional)")}</Label><Input id={`draft-meal-${index}-time`} type="time" value={meal.time ?? ""} onChange={(e) => update("time", e.target.value || null)} /></div></div>
    {meal.items.map((item, itemIndex) => <fieldset key={itemIndex} className="rounded-md border p-3"><legend className="px-1 font-medium">{t("Ingredient {index}", { index: itemIndex + 1 })}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1 sm:col-span-2"><Label htmlFor={`draft-item-${index}-${itemIndex}-name`}>{t("Food name")}</Label><Input id={`draft-item-${index}-${itemIndex}-name`} value={item.name} onChange={(e) => updateItem(itemIndex, "name", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-quantity`}>{t("Consumed quantity")}</Label><Input id={`draft-item-${index}-${itemIndex}-quantity`} inputMode="decimal" value={item.quantity ?? ""} onChange={(e) => updateItem(itemIndex, "quantity", e.target.value || null)} placeholder={t("Required")} /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-unit`}>{t("Unit")}</Label><Input id={`draft-item-${index}-${itemIndex}-unit`} list="quick-entry-units" value={item.unit ?? ""} onChange={(e) => updateItem(itemIndex, "unit", e.target.value || null)} placeholder={t("Required")} /></div>
      {nutrientFields.map((field) => <div className="space-y-1" key={field}><Label htmlFor={`draft-item-${index}-${itemIndex}-${field}`}>{t(nutrientLabels[field] as never)} · {t("full quantity")}</Label><Input id={`draft-item-${index}-${itemIndex}-${field}`} inputMode="decimal" value={item[field] ?? ""} onChange={(e) => updateItem(itemIndex, field, e.target.value || null)} placeholder={t("Required")} /></div>)}
    </div>{item.productSuggestions.length > 0 && <div className="mt-3 space-y-2 rounded-md border border-primary/30 bg-muted/40 p-3 text-sm"><p><strong>{t("Possible saved-food matches")}</strong>{t(" · compare brand and reference values:")}</p>{item.productSuggestions.map((product) => <div key={product.id} className="flex flex-col gap-1 rounded border bg-background p-2 sm:flex-row sm:items-center sm:justify-between"><span>{product.name}{product.brand ? ` · ${product.brand}` : ""}<small className="block text-muted-foreground">{product.calories} kcal · P {product.proteinG} g · C {product.carbsG} g · F {product.fatG} g per {product.referenceQuantity} {product.referenceUnit === "G" ? "g" : "ml"} · {t(product.nutritionSource === "ESTIMATE" ? "saved estimate" : "user-entered label")}</small></span><Button type="button" size="sm" variant="outline" onClick={() => applyProduct(itemIndex, product.id)}>{item.selectedProductId === product.id ? t("Selected") : t("Use this product")}</Button></div>)}<p className="text-xs text-muted-foreground">{t("Selecting a product recalculates this portion. Nothing is saved until approval.")}</p></div>}{item.selectedProductId && <p className="mt-2 text-xs text-muted-foreground">{t("Product nutrition is calculated for the full consumed quantity. You can still edit each value.")}</p>}<label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={item.isEstimate} onChange={(e) => updateItem(itemIndex, "isEstimate", e.target.checked)} />{t("Nutrition estimate")}</label>{item.assumption && <p className="mt-2 text-xs text-muted-foreground">{localizeQuickEntryMessage(locale, item.assumption)}</p>}
    {(() => { const reference = toReferenceNutrition(item.quantity, item.unit, item); const eligible = reference.ok && !item.selectedProductId; return <div className="mt-3 space-y-2 rounded-md border p-3"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={item.saveToLibrary} disabled={!eligible} onChange={(e) => updateItem(itemIndex, "saveToLibrary", e.target.checked)} />{t("Save this ingredient to Food Library as an estimate")}</label>{item.saveToLibrary && eligible && <div className="space-y-2"><div className="grid gap-2 sm:grid-cols-2"><div><Label htmlFor={`draft-item-${index}-${itemIndex}-library-name`}>{t("Library food name")}</Label><Input id={`draft-item-${index}-${itemIndex}-library-name`} value={item.libraryName} onChange={(e) => updateItem(itemIndex, "libraryName", e.target.value)} /></div><div><Label htmlFor={`draft-item-${index}-${itemIndex}-library-brand`}>{t("Brand (optional)")}</Label><Input id={`draft-item-${index}-${itemIndex}-library-brand`} value={item.libraryBrand ?? ""} onChange={(e) => updateItem(itemIndex, "libraryBrand", e.target.value || null)} /></div></div><p className="text-xs text-muted-foreground">{t("Creates an ESTIMATE per 100 ")}{reference.value.referenceUnit === "G" ? "g" : "ml"}: {reference.value.calories} kcal · P {reference.value.proteinG} g · C {reference.value.carbsG} g · F {reference.value.fatG} g.</p></div>}{!eligible && <p className="text-xs text-muted-foreground">{item.selectedProductId ? t("An existing product is selected.") : reference.ok ? t("A selected product is already linked.") : reference.reason}</p>}{eligible && item.productSuggestions.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{t("A possible product already exists. Select it above instead of saving a duplicate.")}</p>}</div>; })()}
    {productError && <p role="alert" className="mt-2 text-xs text-destructive">{localizeQuickEntryMessage(locale, productError)}</p>}</fieldset>)}
    <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm">{t("Meal total: ")}{totals ? `${totals.calories} kcal · P ${totals.proteinG} g · C ${totals.carbsG} g · F ${totals.fatG} g` : t("Complete nutrient totals to calculate")}</p>
    <div className="space-y-1"><Label htmlFor={`draft-meal-${index}-notes`}>{t("Notes (optional)")}</Label><Textarea id={`draft-meal-${index}-notes`} value={meal.notes ?? ""} onChange={(e) => update("notes", e.target.value || null)} /></div>
  </CardContent></Card>;
}

export function DraftActivityEditor({ activity, index, onChange, onRemove }: { activity: Activity; index: number; onChange: (activity: Activity) => void; onRemove: () => void }) {
  const t = useCopy();
  const locale: Locale = useContext(LocaleContext);
  const update = <K extends keyof Activity>(field: K, value: Activity[K]) => onChange({ ...activity, [field]: value });
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>{t("Activity {index}", { index: index + 1 })}</CardTitle><Button type="button" size="sm" variant="outline" onClick={onRemove}>{t("Remove activity")}</Button></CardHeader><CardContent className="space-y-3"><div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-type`}>{t("Activity type")}</Label><select id={`draft-activity-${index}-type`} className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={activity.type} onChange={(e) => update("type", e.target.value as Activity["type"])}>{Object.entries(activityLabels).map(([value, label]) => <option key={value} value={value}>{t(label as never)}</option>)}</select></div>
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-time`}>{t("Start time (optional)")}</Label><Input id={`draft-activity-${index}-time`} type="time" value={activity.time ?? ""} onChange={(e) => update("time", e.target.value || null)} /></div>
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-duration`}>{t("Duration (minutes, optional)")}</Label><Input id={`draft-activity-${index}-duration`} type="number" min="1" max="1440" step="1" value={activity.durationMinutes ?? ""} onChange={(e) => update("durationMinutes", e.target.value === "" ? null : Number(e.target.value))} /></div>
    {activity.type === "RUN" && <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-distance`}>{t("Distance (km, optional)")}</Label><Input id={`draft-activity-${index}-distance`} inputMode="decimal" value={activity.distanceKm ?? ""} onChange={(e) => update("distanceKm", e.target.value || null)} /></div>}
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-energy`}>{t("Estimated calories burned (optional)")}</Label><Input id={`draft-activity-${index}-energy`} inputMode="decimal" value={activity.caloriesBurned ?? ""} onChange={(e) => update("caloriesBurned", e.target.value || null)} /></div>
  </div><div className="space-y-1"><Label htmlFor={`draft-activity-${index}-notes`}>{t("Notes (optional)")}</Label><Textarea id={`draft-activity-${index}-notes`} value={activity.notes ?? ""} onChange={(e) => update("notes", e.target.value || null)} /></div>{activity.assumption && <p className="text-xs text-muted-foreground">{localizeQuickEntryMessage(locale, activity.assumption)}</p>}</CardContent></Card>;
}
