"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveMealAction, type FormMeal } from "./actions";
import { createMealSchema, updateMealSchema } from "./schema";
import { nutrientSchema } from "@/lib/validation/fields";
import { mealNutritionTotals } from "@/lib/nutrition/totals";
import type { MealView, ServiceError } from "@/features/journal/service";
import { timeInTimeZone } from "@/lib/dates/calendar-date";
import { calculateProductNutrition } from "@/lib/nutrition/product-calculator";
import type { FoodProductView } from "@/features/foods/service";

type Item = { name: string; quantity: string; unit: string; calories: string; proteinG: string; carbsG: string; fatG: string; isEstimate: boolean; foodProductId: string | null; nutritionSource: "USER_LABEL" | "ESTIMATE" | null };
const emptyItem = (): Item => ({ name: "", quantity: "", unit: "g", calories: "", proteinG: "", carbsG: "", fatG: "", isEstimate: false, foodProductId: null, nutritionSource: null });
const nutrients = ["calories", "proteinG", "carbsG", "fatG"] as const;
const labels = { calories: "Calories (kcal)", proteinG: "Protein (g)", carbsG: "Carbs (g)", fatG: "Fat (g)" };

function errorText(error: ServiceError): string {
  if (!error.issues?.length) return error.message;
  return error.issues.map((issue) => {
    const match = /^items\.(\d+)\.(.+)$/.exec(issue.path);
    return `${match ? `Item ${Number(match[1]) + 1} ${match[2]}` : issue.path || "Meal"}: ${issue.message}`;
  }).join(" · ");
}

export function MealForm({ date, timeZone, meal, products = [], onDone }: { date: string; timeZone: string; meal?: MealView; products?: FoodProductView[]; onDone: (saved?: boolean) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const [name, setName] = useState(meal?.name ?? "");
  const [time, setTime] = useState(meal?.eatenAt ? timeInTimeZone(meal.eatenAt, timeZone) : "");
  const [notes, setNotes] = useState(meal?.notes ?? "");
  const [items, setItems] = useState<Item[]>(meal?.items.map(({ id: _id, ...item }) => { void _id; return item; }) ?? [emptyItem()]);
  const [error, setError] = useState("");
  const updateItem = (index: number, field: keyof Item, value: string | boolean | null) => setItems((current) => current.map((item, position) => {
    if (position !== index) return item;
    const next = { ...item, [field]: value } as Item;
    if ((field === "quantity" || field === "unit") && next.foodProductId) {
      const product = products.find((entry) => entry.id === next.foodProductId);
      const calculation = product ? calculateProductNutrition(product, next.quantity, next.unit) : null;
      if (calculation?.ok) return { ...next, ...calculation.value };
      return { ...next, calories: "", proteinG: "", carbsG: "", fatG: "" };
    }
    return next;
  }));
  const selectProduct = (index: number, id: string) => setItems((current) => current.map((item, position) => {
    if (position !== index) return item;
    const product = products.find((entry) => entry.id === id);
    if (!product) return { ...item, foodProductId: null, nutritionSource: null, isEstimate: false };
    const unit = product.referenceUnit === "G" ? "g" : "ml";
    const calculation = calculateProductNutrition(product, item.quantity, unit);
    return { ...item, name: product.name, unit, foodProductId: product.id, nutritionSource: product.nutritionSource, isEstimate: product.nutritionSource === "ESTIMATE", ...(calculation.ok ? calculation.value : { calories: "", proteinG: "", carbsG: "", fatG: "" }) };
  }));
  const totalsReady = items.every((item) => nutrients.every((field) => nutrientSchema.safeParse(item[field]).success));
  const totals = totalsReady ? mealNutritionTotals(items) : null;

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    const draft: FormMeal = { id: meal?.id, date, name, time, notes, items };
    const checked = (meal ? updateMealSchema : createMealSchema).safeParse({ ...(meal ? { id: meal.id } : {}), date, name, eatenAt: null, notes: notes || null, items });
    if (!checked.success) {
      setError(errorText({ code: "VALIDATION", message: "Check the meal details", issues: checked.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })) }));
      return;
    }
    submitting.current = true;
    startTransition(async () => {
      try {
        const result = await saveMealAction(draft);
        if (!result.ok) { setError(errorText(result.error)); return; }
        router.refresh();
        onDone(true);
      } catch { setError("Could not save the meal. Check your connection and try again."); }
      finally { submitting.current = false; }
    });
  }

  return <Card className="border-primary/30"><CardHeader><CardTitle>{meal ? "Edit meal" : "Add meal"}</CardTitle></CardHeader><CardContent>
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="meal-name">Meal name or category</Label><Input id="meal-name" list="meal-categories" value={name} onChange={(event) => setName(event.target.value)} placeholder="Breakfast" required /><datalist id="meal-categories"><option value="Breakfast"/><option value="Lunch"/><option value="Dinner"/><option value="Snack"/></datalist></div><div className="space-y-2"><Label htmlFor="meal-time">Eating time (optional)</Label><Input id="meal-time" type="time" value={time} onChange={(event) => setTime(event.target.value)} /></div></div>
      <div className="space-y-2"><Label htmlFor="meal-notes">Notes (optional)</Label><Textarea id="meal-notes" value={notes} onChange={(event) => setNotes(event.target.value)} /></div>
      <div className="space-y-4"><div><h3 className="font-medium">Food items</h3><p className="text-sm text-muted-foreground">Enter nutrients for the full consumed quantity, not per 100 g.</p></div>
        {items.map((item, index) => <fieldset key={index} className="rounded-lg border p-4"><legend className="px-1 font-medium">Item {index + 1}</legend><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1 sm:col-span-2"><Label htmlFor={`item-${index}-product`}>Saved food (optional)</Label><select id={`item-${index}-product`} className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={item.foodProductId ?? ""} onChange={(e) => selectProduct(index, e.target.value)}><option value="">Manual ingredient</option>{products.map((product) => <option key={product.id} value={product.id}>{product.name}{product.brand ? ` · ${product.brand}` : ""} · {product.nutritionSource === "ESTIMATE" ? "estimated" : "label"}</option>)}</select></div>
          <div className="space-y-1 sm:col-span-2"><Label htmlFor={`item-${index}-name`}>Food name</Label><Input id={`item-${index}-name`} value={item.name} onChange={(e) => updateItem(index, "name", e.target.value)} required /></div>
          <div className="space-y-1"><Label htmlFor={`item-${index}-quantity`}>Consumed quantity</Label><Input id={`item-${index}-quantity`} inputMode="decimal" value={item.quantity} onChange={(e) => updateItem(index, "quantity", e.target.value)} placeholder="150" required /></div>
          <div className="space-y-1"><Label htmlFor={`item-${index}-unit`}>Unit</Label><Input id={`item-${index}-unit`} value={item.unit} onChange={(e) => updateItem(index, "unit", e.target.value)} placeholder="g" required /></div>
          {nutrients.map((field) => <div className="space-y-1" key={field}><Label htmlFor={`item-${index}-${field}`}>{labels[field]}</Label><Input id={`item-${index}-${field}`} inputMode="decimal" value={item[field]} onChange={(e) => updateItem(index, field, e.target.value)} placeholder="0" required /></div>)}
        </div>{item.foodProductId && item.nutritionSource && <p className="mt-2 text-xs text-muted-foreground">Scaled from saved product {item.nutritionSource === "ESTIMATE" ? "estimate" : "user-entered label values"}; nutrients below are totals for this consumed amount. Edit any value if needed.</p>}<div className="mt-3 flex items-center justify-between"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={item.isEstimate} onChange={(e) => updateItem(index, "isEstimate", e.target.checked)} />Estimated nutrition</label><Button type="button" variant="ghost" size="sm" disabled={items.length === 1 || pending} onClick={() => setItems((current) => current.filter((_, position) => position !== index))}>Remove item</Button></div></fieldset>)}
        <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, emptyItem()])} disabled={pending}>Add food item</Button>
      </div>
      <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm">Meal total: {totals ? `${totals.calories} kcal · ${totals.proteinG} g protein · ${totals.carbsG} g carbs · ${totals.fatG} g fat` : "Complete nutrient fields to see totals"}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save meal"}</Button><Button type="button" variant="outline" onClick={() => onDone()} disabled={pending}>Cancel</Button></div>
    </form>
  </CardContent></Card>;
}
