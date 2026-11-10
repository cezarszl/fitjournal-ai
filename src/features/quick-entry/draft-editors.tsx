"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { activityLabels } from "@/features/activities/labels";
import { mealNutritionTotals } from "@/lib/nutrition/totals";
import { nutrientSchema } from "@/lib/validation/fields";
import type { EntryDraft } from "./draft-schema";

type Meal = EntryDraft["meals"][number];
type Item = Meal["items"][number];
type Activity = EntryDraft["activities"][number];
const nutrientFields = ["calories", "proteinG", "carbsG", "fatG"] as const;
const nutrientLabels = { calories: "Calories (kcal)", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)" };

export function DraftMealEditor({ meal, index, onChange, onRemove }: { meal: Meal; index: number; onChange: (meal: Meal) => void; onRemove: () => void }) {
  const update = (field: "name" | "time" | "notes", value: string | null) => onChange({ ...meal, [field]: value });
  const updateItem = (itemIndex: number, field: keyof Item, value: string | boolean | null) => onChange({ ...meal, items: meal.items.map((item, i) => i === itemIndex ? { ...item, [field]: value } : item) });
  const ready = meal.items.every((item) => nutrientFields.every((field) => item[field] !== null && nutrientSchema.safeParse(item[field]).success));
  const totals = ready ? mealNutritionTotals(meal.items.map((item) => ({ calories: item.calories!, proteinG: item.proteinG!, carbsG: item.carbsG!, fatG: item.fatG! }))) : null;
  return <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle>Meal {index + 1}</CardTitle><Button type="button" size="sm" variant="outline" onClick={onRemove}>Remove meal</Button></CardHeader><CardContent className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-name`}>Meal name</Label><Input id={`draft-meal-${index}-name`} value={meal.name} onChange={(e) => update("name", e.target.value)} /></div><div className="space-y-1"><Label htmlFor={`draft-meal-${index}-time`}>Eating time (optional)</Label><Input id={`draft-meal-${index}-time`} type="time" value={meal.time ?? ""} onChange={(e) => update("time", e.target.value || null)} /></div></div>
    {meal.items.map((item, itemIndex) => <fieldset key={itemIndex} className="rounded-md border p-3"><legend className="px-1 font-medium">Ingredient {itemIndex + 1}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="space-y-1 sm:col-span-2"><Label htmlFor={`draft-item-${index}-${itemIndex}-name`}>Food name</Label><Input id={`draft-item-${index}-${itemIndex}-name`} value={item.name} onChange={(e) => updateItem(itemIndex, "name", e.target.value)} /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-quantity`}>Consumed quantity</Label><Input id={`draft-item-${index}-${itemIndex}-quantity`} inputMode="decimal" value={item.quantity ?? ""} onChange={(e) => updateItem(itemIndex, "quantity", e.target.value || null)} placeholder="Required" /></div>
      <div className="space-y-1"><Label htmlFor={`draft-item-${index}-${itemIndex}-unit`}>Unit</Label><Input id={`draft-item-${index}-${itemIndex}-unit`} list="quick-entry-units" value={item.unit ?? ""} onChange={(e) => updateItem(itemIndex, "unit", e.target.value || null)} placeholder="Required" /></div>
      {nutrientFields.map((field) => <div className="space-y-1" key={field}><Label htmlFor={`draft-item-${index}-${itemIndex}-${field}`}>{nutrientLabels[field]} · full quantity</Label><Input id={`draft-item-${index}-${itemIndex}-${field}`} inputMode="decimal" value={item[field] ?? ""} onChange={(e) => updateItem(itemIndex, field, e.target.value || null)} placeholder="Required" /></div>)}
    </div><label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={item.isEstimate} onChange={(e) => updateItem(itemIndex, "isEstimate", e.target.checked)} />AI nutrition estimate · review before saving; not verified label data</label>{item.assumption && <p className="mt-2 text-xs text-muted-foreground">{item.assumption}</p>}</fieldset>)}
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
