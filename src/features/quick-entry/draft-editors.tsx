"use client";

import { useState } from "react";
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

type Meal = EntryDraft["meals"][number];
type Item = Meal["items"][number];
type Activity = EntryDraft["activities"][number];
const nutrientFields = ["calories", "proteinG", "carbsG", "fatG"] as const;
const nutrientLabels = { calories: "Calories (kcal)", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)" };

export function DraftMealEditor({ meal, index, onChange, onRemove }: { meal: Meal; index: number; onChange: (meal: Meal) => void; onRemove: () => void }) {
  const [productError, setProductError] = useState("");
  const update = (field: "name" | "time" | "notes", value: string | null) => onChange({ ...meal, [field]: value });
  const updateItem = (itemIndex: number, field: keyof Item, value: string | boolean | null) => onChange({ ...meal, items: meal.items.map((item, i) => {
    if (i !== itemIndex) return item;
    const next = { ...item, [field]: value } as Item;
    if ((field === "quantity" || field === "unit") && next.selectedProductId && next.productSuggestion) {
      const calculation = calculateProductNutrition(next.productSuggestion, next.quantity ?? "", next.unit ?? "");
      if (calculation.ok) { setProductError(""); return { ...next, ...calculation.value }; }
      setProductError("The saved product uses a different unit family. Choose g/kg or ml/l to use its values, or enter totals manually.");
      return { ...next, calories: null, proteinG: null, carbsG: null, fatG: null };
    }
    return next;
  }) });
  const applyProduct = (itemIndex: number) => {
    const item = meal.items[itemIndex]; const product = item.productSuggestion;
    if (!product) return;
    const calculation = calculateProductNutrition(product, item.quantity ?? "", item.unit ?? "");
    if (!calculation.ok) { setProductError("The product reference and consumed unit are incompatible. Change the unit or enter the full-quantity nutrient totals manually."); return; }
    setProductError("");
    onChange({ ...meal, items: meal.items.map((current, i) => i === itemIndex ? { ...current, ...calculation.value, selectedProductId: product.id, isEstimate: product.nutritionSource === "ESTIMATE", assumption: `Applied saved product ${product.name}; values scaled from ${product.referenceQuantity} ${product.referenceUnit === "G" ? "g" : "ml"}.` } : current) });
  };
  const ready = meal.items.every((item) => nutrientFields.every((field) => item[field] !== null && nutrientSchema.safeParse(item[field]).success));
  const totals = ready ? mealNutritionTotals(meal.items.map((item) => ({ calories: item.calories!, proteinG: item.proteinG!, carbsG: item.carbsG!, fatG: item.fatG! }))) : null;
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>Meal {index + 1}</CardTitle><Button type="button" size="sm" variant="outline" onClick={onRemove}>Remove meal</Button></CardHeader><CardContent className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-name`}>Meal name</Label><Input id={`draft-meal-${index}-name`} value={meal.name} onChange={(e) => update("name", e.target.value)} /></div><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-time`}>Eating time (optional)</Label><Input id={`draft-meal-${index}-time`} type="time" value={meal.time ?? ""} onChange={(e) => update("time", e.target.value || null)} /></div></div>
    {meal.items.map((item, itemIndex) => <fieldset key={itemIndex} className="rounded-md border p-3"><legend className="px-1 font-medium">Ingredient {itemIndex + 1}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1 sm:col-span-2"><Label htmlFor={`draft-item-${index}-${itemIndex}-name`}>Food name</Label><Input id={`draft-item-${index}-${itemIndex}-name`} value={item.name} onChange={(e) => updateItem(itemIndex, "name", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-quantity`}>Consumed quantity</Label><Input id={`draft-item-${index}-${itemIndex}-quantity`} inputMode="decimal" value={item.quantity ?? ""} onChange={(e) => updateItem(itemIndex, "quantity", e.target.value || null)} placeholder="Required" /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-unit`}>Unit</Label><Input id={`draft-item-${index}-${itemIndex}-unit`} list="quick-entry-units" value={item.unit ?? ""} onChange={(e) => updateItem(itemIndex, "unit", e.target.value || null)} placeholder="Required" /></div>
      {nutrientFields.map((field) => <div className="space-y-1" key={field}><Label htmlFor={`draft-item-${index}-${itemIndex}-${field}`}>{nutrientLabels[field]} · full quantity</Label><Input id={`draft-item-${index}-${itemIndex}-${field}`} inputMode="decimal" value={item[field] ?? ""} onChange={(e) => updateItem(itemIndex, field, e.target.value || null)} placeholder="Required" /></div>)}
    </div>{item.productSuggestion && <div className="mt-3 rounded-md border border-primary/30 bg-muted/40 p-3 text-sm"><p><strong>Possible saved-food match:</strong> {item.productSuggestion.name}{item.productSuggestion.brand ? ` · ${item.productSuggestion.brand}` : ""}</p><p className="text-xs text-muted-foreground">{item.productSuggestion.nutritionSource === "ESTIMATE" ? "Saved estimate" : "User-entered label values"} per {item.productSuggestion.referenceQuantity} {item.productSuggestion.referenceUnit === "G" ? "g" : "ml"}. This suggestion does not replace the draft unless you choose it.</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => applyProduct(itemIndex)}>{item.selectedProductId === item.productSuggestion.id ? "Reapply saved product values" : "Use this saved product"}</Button>{item.selectedProductId === item.productSuggestion.id && <span className="ml-2 text-xs text-muted-foreground">Selected by you</span>}</div>}{item.selectedProductId && <p className="mt-2 text-xs text-muted-foreground">Product nutrition is calculated for the full consumed quantity. You can still edit each value.</p>}<label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={item.isEstimate} onChange={(e) => updateItem(itemIndex, "isEstimate", e.target.checked)} />Nutrition estimate</label>{item.assumption && <p className="mt-2 text-xs text-muted-foreground">{item.assumption}</p>}{productError && <p role="alert" className="mt-2 text-xs text-destructive">{productError}</p>}</fieldset>)}
    <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm">Meal total: {totals ? `${totals.calories} kcal · P ${totals.proteinG} g · C ${totals.carbsG} g · F ${totals.fatG} g` : "Complete nutrient totals to calculate"}</p>
    <div className="space-y-1"><Label htmlFor={`draft-meal-${index}-notes`}>Notes (optional)</Label><Textarea id={`draft-meal-${index}-notes`} value={meal.notes ?? ""} onChange={(e) => update("notes", e.target.value || null)} /></div>
  </CardContent></Card>;
}

export function DraftActivityEditor({ activity, index, onChange, onRemove }: { activity: Activity; index: number; onChange: (activity: Activity) => void; onRemove: () => void }) {
  const update = <K extends keyof Activity>(field: K, value: Activity[K]) => onChange({ ...activity, [field]: value });
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>Activity {index + 1}</CardTitle><Button type="button" size="sm" variant="outline" onClick={onRemove}>Remove activity</Button></CardHeader><CardContent className="space-y-3"><div className="grid gap-3 sm:grid-cols-2">
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-type`}>Activity type</Label><select id={`draft-activity-${index}-type`} className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={activity.type} onChange={(e) => update("type", e.target.value as Activity["type"])}>{Object.entries(activityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-time`}>Start time (optional)</Label><Input id={`draft-activity-${index}-time`} type="time" value={activity.time ?? ""} onChange={(e) => update("time", e.target.value || null)} /></div>
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-duration`}>Duration (minutes, optional)</Label><Input id={`draft-activity-${index}-duration`} type="number" min="1" max="1440" step="1" value={activity.durationMinutes ?? ""} onChange={(e) => update("durationMinutes", e.target.value === "" ? null : Number(e.target.value))} /></div>
    {activity.type === "RUN" && <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-distance`}>Distance (km, optional)</Label><Input id={`draft-activity-${index}-distance`} inputMode="decimal" value={activity.distanceKm ?? ""} onChange={(e) => update("distanceKm", e.target.value || null)} /></div>}
    <div className="space-y-1"><Label htmlFor={`draft-activity-${index}-energy`}>Estimated calories burned (optional)</Label><Input id={`draft-activity-${index}-energy`} inputMode="decimal" value={activity.caloriesBurned ?? ""} onChange={(e) => update("caloriesBurned", e.target.value || null)} /></div>
  </div><div className="space-y-1"><Label htmlFor={`draft-activity-${index}-notes`}>Notes (optional)</Label><Textarea id={`draft-activity-${index}-notes`} value={activity.notes ?? ""} onChange={(e) => update("notes", e.target.value || null)} /></div>{activity.assumption && <p className="text-xs text-muted-foreground">{activity.assumption}</p>}</CardContent></Card>;
}
