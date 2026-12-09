"use client";

import { useContext, useState, useTransition } from "react";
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
import { LocaleContext, useCopy } from "@/i18n/copy";
import { formatNumber, localizeMessage } from "@/i18n/shared";
import { EmptyState } from "@/components/dashboard/empty-state";
import { SectionHeader } from "@/components/dashboard/page-header";
import { Utensils } from "lucide-react";

export function MealList({ date, timeZone, meals, products = [] }: { date: string; timeZone: string; meals: MealView[]; products?: FoodProductView[] }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const number = (value: string) => formatNumber(value, locale, { maximumFractionDigits: 2 });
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
        if (!result.ok) { setError(localizeMessage(locale, result.error.message)); return; }
        setNotice(t("Meal deleted.")); router.refresh();
      } catch { setError(t("Could not delete the meal. Try again.")); }
    });
  }
  return <section className="space-y-4" aria-labelledby="meals-heading">
    <SectionHeader id="meals-heading" title={t("Meals")} description={t("Food and nutrition for this day")} action={<Button onClick={() => setEditing("new")}>{t("Add meal")}</Button>} />
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing === "new" && <MealForm date={date} timeZone={timeZone} products={products} onDone={(saved) => { setEditing(null); if (saved) setNotice(t("Meal saved.")); }} />}
    {meals.length === 0 ? <EmptyState icon={<Utensils className="size-5" />} title={t("No meals recorded yet")} description={t("Add your first meal to see your daily nutrition totals.")} /> :
      <div className="grid min-w-0 gap-3">{meals.map((meal) => <div key={meal.id} className="min-w-0 space-y-3">{editing === meal.id ? <MealForm date={date} timeZone={timeZone} products={products} meal={meal} onDone={(saved) => { setEditing(null); if (saved) setNotice(t("Meal saved.")); }} /> : <Card className="min-w-0 rounded-2xl shadow-sm"><CardHeader className="flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:p-5"><div className="min-w-0"><CardTitle className="break-words">{meal.name}</CardTitle>{meal.eatenAt && <p className="mt-1 text-sm text-muted-foreground">{timeInTimeZone(meal.eatenAt, timeZone)}</p>}</div><div className="flex w-full flex-wrap gap-2 sm:w-auto"><Button className="min-h-10 flex-1 sm:flex-none" variant="outline" size="sm" onClick={() => setEditing(meal.id)}>{t("Edit")}</Button><AlertDialog><AlertDialogTrigger asChild><Button className="min-h-10 flex-1 sm:flex-none" variant="destructive" size="sm" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete {name}:", { name: meal.name })}</AlertDialogTitle><AlertDialogDescription>{t("This will permanently remove the meal and all its food items.")}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={() => remove(meal.id)}>{t("Delete meal")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></div></CardHeader><CardContent className="p-4 pt-0 sm:p-5 sm:pt-0"><ul className="space-y-2 text-sm">{meal.items.map((item) => <li key={item.id} className="flex min-w-0 items-start justify-between gap-2 border-b py-2 last:border-0"><span className="min-w-0 break-words">{item.name} <span className="text-muted-foreground">· {number(item.quantity)} {item.unit}{item.isEstimate ? ` · ${t("estimated")}` : item.nutritionSource === "USER_LABEL" ? ` · ${t("product")}` : ""}</span></span><span className="shrink-0 whitespace-nowrap tabular-nums">{number(item.calories)} kcal</span></li>)}</ul><p className="mt-3 break-words border-t pt-3 text-sm font-medium tabular-nums">{number(meal.totals.calories)} kcal · {t("Protein")}: {number(meal.totals.proteinG)} g · {t("Carbohydrates")}: {number(meal.totals.carbsG)} g · {t("Fat")}: {number(meal.totals.fatG)} g</p>{meal.notes && <p className="mt-2 break-words text-sm text-muted-foreground">{meal.notes}</p>}<SaveMealTemplate meal={meal} onSaved={() => { setNotice(t("Meal saved as a reusable template.")); router.refresh(); }} /></CardContent></Card>}</div>)}</div>}
  </section>;
}

function SaveMealTemplate({ meal, onSaved }: { meal: MealView; onSaved: () => void }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const [open, setOpen] = useState(false); const [name, setName] = useState(meal.name); const [error, setError] = useState(""); const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent) { event.preventDefault(); startTransition(async () => { const result = await saveMealAsTemplateAction({ mealId: meal.id, name, description: null }); if (!result.ok) { setError(localizeMessage(locale, result.error.message)); return; } setError(""); setOpen(false); onSaved(); }); }
  return <div className="mt-3">{open ? <form onSubmit={submit} className="flex flex-wrap items-end gap-2"><div className="min-w-40 flex-1 space-y-1"><Label htmlFor={`template-from-${meal.id}`}>{t("Saved meal name")}</Label><Input id={`template-from-${meal.id}`} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required /></div><Button size="sm" disabled={pending}>{pending ? t("Saving…") : t("Save template")}</Button><Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>{t("Cancel")}</Button>{error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}</form> : <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(true)}>{t("Save as reusable meal")}</Button>}</div>;
}
