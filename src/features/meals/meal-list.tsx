"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { timeInTimeZone } from "@/lib/dates/calendar-date";
import { deleteMealAction } from "./actions";
import { MealForm } from "./meal-form";
import type { MealView } from "@/features/journal/service";
import type { FoodProductView } from "@/features/foods/service";
import { saveMealAsTemplateAction } from "@/features/foods/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCopy } from "@/i18n/copy";

export function MealList({ date, timeZone, meals, products = [] }: { date: string; timeZone: string; meals: MealView[]; products?: FoodProductView[] }) {
  const t = useCopy();
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  function remove(id: string) {
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await deleteMealAction(id, date);
        if (!result.ok) { setError(result.error.message); return; }
        setNotice(t("Meal deleted.")); router.refresh();
      } catch { setError(t("Could not delete the meal. Try again.")); }
    });
  }
  return <section className="space-y-4" aria-labelledby="meals-heading">
    <div className="flex items-center justify-between gap-4"><div><h2 id="meals-heading" className="text-2xl font-semibold">{t("Meals")}</h2><p className="text-sm text-muted-foreground">{t("Food and nutrition for this day")}</p></div><Button onClick={() => setEditing("new")}>{t("Add meal")}</Button></div>
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing === "new" && <MealForm date={date} timeZone={timeZone} products={products} onDone={(saved) => { setEditing(null); if (saved) setNotice(t("Meal saved.")); }} />}
    {meals.length === 0 ? <Card><CardContent className="py-10 text-center"><p className="font-medium">{t("No meals recorded yet")}</p><p className="mt-1 text-sm text-muted-foreground">{t("Add your first meal to see your daily nutrition totals.")}</p></CardContent></Card> :
      <div className="grid gap-4 lg:grid-cols-2">{meals.map((meal) => <div key={meal.id} className="space-y-3">{editing === meal.id ? <MealForm date={date} timeZone={timeZone} products={products} meal={meal} onDone={(saved) => { setEditing(null); if (saved) setNotice(t("Meal saved.")); }} /> : <Card><CardHeader className="flex flex-row items-start justify-between gap-3"><div><CardTitle>{meal.name}</CardTitle>{meal.eatenAt && <p className="mt-1 text-sm text-muted-foreground">{timeInTimeZone(meal.eatenAt, timeZone)}</p>}</div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setEditing(meal.id)}>{t("Edit")}</Button><AlertDialog><AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete {name}:", { name: meal.name })}</AlertDialogTitle><AlertDialogDescription>{t("This will permanently remove the meal and all its food items.")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={() => remove(meal.id)}>{t("Delete meal")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></CardHeader><CardContent><ul className="space-y-2 text-sm">{meal.items.map((item) => <li key={item.id} className="flex justify-between gap-3 border-b py-2 last:border-0"><span>{item.name} <span className="text-muted-foreground">· {item.quantity} {item.unit}{item.isEstimate ? ` · ${t("estimated")}` : item.nutritionSource === "USER_LABEL" ? ` · ${t("product")}` : ""}</span></span><span className="whitespace-nowrap tabular-nums">{item.calories} kcal</span></li>)}</ul><p className="mt-3 border-t pt-3 text-sm font-medium tabular-nums">{meal.totals.calories} kcal · {t("Protein")}: {meal.totals.proteinG} g · {t("Carbohydrates")}: {meal.totals.carbsG} g · {t("Fat")}: {meal.totals.fatG} g</p>{meal.notes && <p className="mt-2 text-sm text-muted-foreground">{meal.notes}</p>}<SaveMealTemplate meal={meal} onSaved={() => { setNotice(t("Meal saved as a reusable template.")); router.refresh(); }} /></CardContent></Card>}</div>)}</div>}
  </section>;
}

function SaveMealTemplate({ meal, onSaved }: { meal: MealView; onSaved: () => void }) {
  const t = useCopy();
  const [open, setOpen] = useState(false); const [name, setName] = useState(meal.name); const [error, setError] = useState(""); const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent) { event.preventDefault(); startTransition(async () => { const result = await saveMealAsTemplateAction({ mealId: meal.id, name, description: null }); if (!result.ok) { setError(result.error.message); return; } setError(""); setOpen(false); onSaved(); }); }
  return <div className="mt-3">{open ? <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><div className="min-w-40 flex-1 space-y-1"><Label htmlFor={`template-from-${meal.id}`}>{t("Saved meal name")}</Label><Input id={`template-from-${meal.id}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></div><Button size="sm" disabled={pending}>{pending ? t("Saving…") : t("Save template")}</Button><Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>{t("Cancel")}</Button>{error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}</form> : <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>{t("Save as reusable meal")}</Button>}</div>;
}
