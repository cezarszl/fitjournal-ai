"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { applyMealTemplateAction } from "./actions";
import type { FoodProductView, MealTemplateView } from "./service";
import { calculateProductNutrition } from "@/lib/nutrition/product-calculator";
import { templateToMealDraft } from "./template-mapping";
import { useCopy } from "@/i18n/copy";
import { useLocale } from "next-intl";
import { localizeMessage, type Locale } from "@/i18n/shared";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";

type ItemDraft = { name: string; quantity: string; unit: string; calories: string; proteinG: string; carbsG: string; fatG: string; isEstimate: boolean; foodProductId: string | null; nutritionSource: "USER_LABEL" | "ESTIMATE" | null };
const fromTemplate = (template: MealTemplateView, date: string): ItemDraft[] => templateToMealDraft(template, date).items;
const nutrientKeys = ["calories", "proteinG", "carbsG", "fatG"] as const;

export function TemplateApplier({ date, templates, products }: { date: string; templates: MealTemplateView[]; products: FoodProductView[] }) {
  const t = useCopy();
  const locale = useLocale() as Locale;
  const router = useRouter(); const [templateId, setTemplateId] = useState(""); const [name, setName] = useState(""); const [items, setItems] = useState<ItemDraft[]>([]); const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [pending, startTransition] = useTransition(); const lock = useRef(false);
  if (!templates.length) return null;
  function select(id: string) { const template = templates.find((item) => item.id === id); setTemplateId(id); setName(template?.name ?? ""); setItems(template ? fromTemplate(template, date) : []); setError(""); }
  function update(index: number, field: keyof ItemDraft, value: string) { setItems((current) => current.map((item, i) => {
    if (i !== index) return item;
    const next = { ...item, [field]: value };
    if (field === "quantity" || field === "unit") {
      const product = next.foodProductId ? products.find((p) => p.id === next.foodProductId) : undefined;
      if (product) { const result = calculateProductNutrition(product, normalizeDecimalInput(next.quantity, locale), next.unit); return { ...next, ...(result.ok ? result.value : { calories: "", proteinG: "", carbsG: "", fatG: "" }) }; }
      return { ...next, calories: "", proteinG: "", carbsG: "", fatG: "" };
    }
    return next;
  })); }
  function save() { if (lock.current || !templateId) return; lock.current = true; setError(""); setNotice(""); const meal = { date, name, eatenAt: null, notes: null, items: items.map((item) => ({ ...item, quantity: normalizeDecimalInput(item.quantity, locale), calories: normalizeDecimalInput(item.calories, locale), proteinG: normalizeDecimalInput(item.proteinG, locale), carbsG: normalizeDecimalInput(item.carbsG, locale), fatG: normalizeDecimalInput(item.fatG, locale) })) }; startTransition(async () => { try { const result = await applyMealTemplateAction({ templateId, date, meal }); if (!result.ok) { setError(localizeMessage(locale, result.error.message)); return; } setNotice(t("Added {name} to {date}.", { name, date })); setTemplateId(""); setItems([]); router.refresh(); } catch { setError(t("Saved meal could not be added. Try again.")); } finally { lock.current = false; } }); }
  return <section aria-labelledby="saved-meal-apply-heading" className="space-y-3"><div><h2 id="saved-meal-apply-heading" className="text-lg font-semibold">{t("Add a saved meal")}</h2><p className="text-sm text-muted-foreground">{t("Review and edit this snapshot before adding it to the selected day.")}</p></div><Card><CardContent className="space-y-4 p-4"><div className="space-y-1"><Label htmlFor="saved-meal-choice">{t("Saved meal")}</Label><select id="saved-meal-choice" className="h-9 w-full rounded-md border bg-background px-3 text-sm" value={templateId} onChange={(e) => select(e.target.value)}><option value="">{t("Choose a template")}</option>{templates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>{templateId && <><div className="space-y-1"><Label htmlFor="saved-meal-name">{t("Meal name")}</Label><Input id="saved-meal-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>{items.map((item, index) => <fieldset key={index} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2 lg:grid-cols-4"><legend className="px-1 text-sm font-medium">{item.name}{item.nutritionSource === "ESTIMATE" || item.isEstimate ? ` · ${t("estimated")}` : item.nutritionSource === "USER_LABEL" ? ` · ${t("user-entered label")}` : ""}</legend><div className="space-y-1"><Label htmlFor={`template-preview-${index}-name`}>{t("Ingredient")}</Label><Input id={`template-preview-${index}-name`} value={item.name} onChange={(e) => update(index, "name", e.target.value)} /></div>{(["quantity", "unit", ...nutrientKeys] as const).map((field) => <div className="space-y-1" key={field}><Label htmlFor={`template-preview-${index}-${field}`}>{t(field === "quantity" ? "Quantity" : field === "unit" ? "Unit" : field === "calories" ? "Calories (kcal)" : field === "proteinG" ? "Protein (g)" : field === "carbsG" ? "Carbohydrates (g)" : "Fat (g)")}</Label><Input id={`template-preview-${index}-${field}`} inputMode="decimal" value={item[field]} onChange={(e) => update(index, field, e.target.value)} /></div>)}{!item.foodProductId && <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">{t("This ingredient has no available linked product; if you change quantity, update its full-quantity nutrient values too.")}</p>}</fieldset>)}<div className="flex flex-wrap items-center gap-3"><Button type="button" disabled={pending || !name.trim() || !items.length} onClick={save}>{pending ? t("Adding…") : t("Add meal to {date}", { date })}</Button><p aria-live="polite" role={error ? "alert" : "status"} className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>{error || notice}</p></div></>}</CardContent></Card></section>;
}
