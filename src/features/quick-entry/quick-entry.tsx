"use client";

import { useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analyzeQuickEntryAction, approveQuickEntryAction } from "./actions";
import { DraftActivityEditor, DraftMealEditor } from "./draft-editors";
import type { EntryDraft } from "./draft-schema";
import { useCopy } from "@/i18n/copy";
import { Sparkles } from "lucide-react";
import type { Locale } from "@/i18n/shared";
import { localizeQuickEntryMessage } from "./user-messages";
import { LocaleContext } from "@/i18n/copy";
import { formatValidationIssue } from "@/i18n/validation";
import type { ValidationIssue } from "@/lib/validation/issue";

type QuickNotice = { kind: "empty" } | { kind: "saved"; meals: number; activities: number; products: number; templateSaved: boolean };

export function QuickEntry({ date }: { date: string }) {
  const t = useCopy();
  const locale: Locale = useContext(LocaleContext);
  const router = useRouter();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [draftLocale, setDraftLocale] = useState<Locale | null>(null);
  const [error, setError] = useState("");
  const [validationIssues, setValidationIssues] = useState<ValidationIssue[]>([]);
  const [notice, setNotice] = useState<QuickNotice | null>(null);
  const [templateMealIndex, setTemplateMealIndex] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [analyzing, startAnalyze] = useTransition();
  const [saving, startSave] = useTransition();
  const analyzeLock = useRef(false);
  const saveLock = useRef(false);
  function analyze() {
    if (analyzeLock.current || saving) return;
    analyzeLock.current = true; setError(""); setValidationIssues([]); setNotice(null);
    startAnalyze(async () => {
      try {
        const result = await analyzeQuickEntryAction({ date, text });
        if (!result.ok) { setValidationIssues(result.error.issues ?? []); setError(result.error.issues?.length ? "Please correct the highlighted fields." : "Analysis failed. Check your connection and try again."); return; }
        setDraft(result.value); setDraftLocale(locale); setTemplateMealIndex(null); setTemplateName("");
        if (!result.value.meals.length && !result.value.activities.length) setNotice({ kind: "empty" });
      } catch { setError(t("Analysis failed. Check your connection and try again.")); }
      finally { analyzeLock.current = false; }
    });
  }
  function approve() {
    if (!draft || saveLock.current || analyzing || saving) return;
    saveLock.current = true; setError(""); setValidationIssues([]); setNotice(null);
    startSave(async () => {
      try {
        const result = await approveQuickEntryAction({ date, draft, saveTemplate: templateMealIndex === null ? null : { mealIndex: templateMealIndex, name: templateName } });
        if (!result.ok) { setValidationIssues(result.error.issues ?? []); setError(result.error.issues?.length ? "Please correct the highlighted fields." : "Could not save the approved entries. Try again."); return; }
        setNotice({ kind: "saved", meals: result.value.mealCount, activities: result.value.activityCount, products: result.value.productCount, templateSaved: result.value.templateSaved });
        setDraft(null); setDraftLocale(null); setText(""); setTemplateMealIndex(null); setTemplateName(""); router.refresh();
      } catch { setError(t("Could not save the approved entries. Try again.")); }
      finally { saveLock.current = false; }
    });
  }
  return <section aria-labelledby="quick-entry-heading" className="space-y-4"><Card className="overflow-hidden rounded-2xl border-primary/30 shadow-sm"><CardHeader className="bg-secondary/35"><CardTitle id="quick-entry-heading" className="flex items-center gap-2"><span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground"><Sparkles aria-hidden="true" className="size-4" /></span>{t("AI Quick Entry")}</CardTitle><p className="max-w-3xl text-sm text-muted-foreground">{t("Describe meals or activities in Polish, English, or German. Analyze creates an editable draft for {date}; only approval saves entries.", { date })}</p></CardHeader><CardContent className="space-y-4 p-4 sm:p-5">
    <div className="space-y-2"><Label htmlFor="quick-entry-text">{t("What did you eat or do?")}</Label><Textarea id="quick-entry-text" value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={4} placeholder={t("Quick entry example")} disabled={analyzing || saving} /><p className="text-xs text-muted-foreground">{t("{count}/2000 characters · No entry is saved during analysis.", { count: text.length })}</p></div>
    <Button type="button" className="min-h-11" onClick={analyze} disabled={analyzing || saving || text.trim().length < 3}>{analyzing ? t("Analyzing…") : t("Analyze")}</Button>
    {error && <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{validationIssues.length ? <><p className="font-medium">{t("Please correct the highlighted fields.")}</p><ul className="mt-1 list-inside list-disc">{validationIssues.slice(0, 8).map((issue, index) => <li key={`${issue.path}-${index}`}>{formatValidationIssue(locale, issue)}</li>)}</ul></> : localizeQuickEntryMessage(locale, error)}</div>}{notice && <p role="status" className="rounded-md bg-muted p-3 text-sm">{notice.kind === "empty" ? t("No entries recognized. Try a more specific description.") : t(notice.templateSaved ? "Saved {meals} meal(s), {activities} activity/activities, and {products} food product(s); a reusable meal template was also created." : "Saved {meals} meal(s), {activities} activity/activities, and {products} food product(s).", { meals: notice.meals, activities: notice.activities, products: notice.products })}</p>}
  </CardContent></Card>
  {draft && <div className="space-y-5"><div><h3 className="text-xl font-semibold">{t("Review draft")}</h3><p className="text-sm text-muted-foreground">{t("Correct missing or estimated values, remove unwanted entries, then approve. Entries will be saved to {date}.", { date })}</p></div>
    {draftLocale && draftLocale !== locale && <p role="status" className="rounded-xl border bg-muted/50 p-3 text-sm text-muted-foreground">{t("Draft explanations were created in {language}; the draft remains editable.", { language: locale === "pl" ? draftLocale === "pl" ? "polskim" : draftLocale === "de" ? "niemieckim" : "angielskim" : locale === "de" ? draftLocale === "pl" ? "Polnisch" : draftLocale === "de" ? "Deutsch" : "Englisch" : draftLocale === "pl" ? "Polish" : draftLocale === "de" ? "German" : "English" })}</p>}
    {draft.mentionedDate && draft.mentionedDate !== date && <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm">{t("The text mentions {mentionedDate}. This draft still targets {date}; navigate to another journal date before analyzing again if needed.", { mentionedDate: draft.mentionedDate, date })}</p>}
    {draft.assumptions.length > 0 && <div className="rounded-xl border bg-muted/50 p-3 text-sm"><strong>{t("Assumptions")}</strong><ul className="mt-1 list-inside list-disc">{draft.assumptions.map((message, index) => <li key={index}>{localizeQuickEntryMessage(locale, message)}</li>)}</ul></div>}
    {draft.warnings.length > 0 && <div role="note" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm"><strong>{t("Warnings")}</strong><ul className="mt-1 list-inside list-disc">{draft.warnings.map((message, index) => <li key={index}>{localizeQuickEntryMessage(locale, message)}</li>)}</ul></div>}
    {draft.clarificationNeeds.length > 0 && <div role="note" className="rounded-xl border border-primary/30 bg-secondary/40 p-3 text-sm"><strong>{t("Needs review")}</strong><ul className="mt-1 list-inside list-disc">{draft.clarificationNeeds.map((message, index) => <li key={index}>{localizeQuickEntryMessage(locale, message)}</li>)}</ul></div>}
    {draft.meals.map((meal, index) => <DraftMealEditor key={`meal-${index}`} meal={meal} index={index} onChange={(changed) => setDraft((current) => current && { ...current, meals: current.meals.map((entry, i) => i === index ? changed : entry) })} onRemove={() => { setDraft((current) => current && { ...current, meals: current.meals.filter((_, i) => i !== index) }); setTemplateMealIndex((current) => current === index ? null : current !== null && current > index ? current - 1 : current); }} />)}
    {draft.meals.length > 0 && <Card><CardHeader><CardTitle>{t("Optional saved meal template")}</CardTitle><p className="text-sm text-muted-foreground">{t("Choose a reviewed meal to save with the same approval. Existing templates are never overwritten.")}</p></CardHeader><CardContent className="space-y-3"><div className="space-y-1"><Label htmlFor="quick-entry-template-meal">{t("Meal to save")}</Label><select id="quick-entry-template-meal" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={templateMealIndex ?? ""} onChange={(event) => { const value = event.target.value; setTemplateMealIndex(value === "" ? null : Number(value)); if (value !== "") setTemplateName(draft.meals[Number(value)]?.name ?? ""); }}><option value="">{t("Do not save a template")}</option>{draft.meals.map((meal, index) => <option value={index} key={index}>{meal.name || t("Meal {index}", { index: index + 1 })}</option>)}</select></div>{templateMealIndex !== null && <div className="space-y-1"><Label htmlFor="quick-entry-template-name">{t("Template name")}</Label><Input id="quick-entry-template-name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} maxLength={120} /></div>}</CardContent></Card>}
    <datalist id="quick-entry-units"><option value="g"/><option value="kg"/><option value="ml"/><option value="l"/><option value="piece"/><option value="slice"/><option value="serving"/></datalist>
    {draft.activities.map((activity, index) => <DraftActivityEditor key={`activity-${index}`} activity={activity} index={index} onChange={(changed) => setDraft((current) => current && { ...current, activities: current.activities.map((entry, i) => i === index ? changed : entry) })} onRemove={() => setDraft((current) => current && { ...current, activities: current.activities.filter((_, i) => i !== index) })} />)}
    <p className="text-sm text-muted-foreground">{t("{count} ingredients selected to add as estimates. Selected existing products are linked only after approval.", { count: draft.meals.flatMap((meal) => meal.items).filter((item) => item.saveToLibrary).length })}</p><div className="flex flex-wrap gap-2"><Button type="button" onClick={approve} disabled={saving || analyzing || draft.meals.length + draft.activities.length === 0}>{saving ? t("Saving…") : t("Approve {count} entries", { count: draft.meals.length + draft.activities.length })}{draft.meals.flatMap((meal) => meal.items).some((item) => item.saveToLibrary) ? t(" and save selected foods") : ""}</Button><Button type="button" variant="outline" onClick={() => { setDraft(null); setDraftLocale(null); }} disabled={saving}>{t("Discard draft")}</Button></div>
  </div>}
  </section>;
}
