"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analyzeQuickEntryAction, approveQuickEntryAction } from "./actions";
import { DraftActivityEditor, DraftMealEditor } from "./draft-editors";
import type { EntryDraft } from "./draft-schema";

export function QuickEntry({ date }: { date: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [templateMealIndex, setTemplateMealIndex] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [analyzing, startAnalyze] = useTransition();
  const [saving, startSave] = useTransition();
  const analyzeLock = useRef(false);
  const saveLock = useRef(false);
  function analyze() {
    if (analyzeLock.current || saving) return;
    analyzeLock.current = true; setError(""); setNotice(""); setDraft(null); setTemplateMealIndex(null); setTemplateName("");
    startAnalyze(async () => {
      try {
        const result = await analyzeQuickEntryAction({ date, text });
        if (!result.ok) { setError(result.error.message); return; }
        setDraft(result.value);
        if (!result.value.meals.length && !result.value.activities.length) setNotice("No entries recognized. Try a more specific description.");
      } catch { setError("Analysis failed. Check your connection and try again."); }
      finally { analyzeLock.current = false; }
    });
  }
  function approve() {
    if (!draft || saveLock.current || analyzing || saving) return;
    saveLock.current = true; setError(""); setNotice("");
    startSave(async () => {
      try {
        const result = await approveQuickEntryAction({ date, draft, saveTemplate: templateMealIndex === null ? null : { mealIndex: templateMealIndex, name: templateName } });
        if (!result.ok) { setError(result.error.issues?.length ? result.error.issues.slice(0, 8).map((issue) => `${issue.path}: ${issue.message}`).join(" · ") : result.error.message); return; }
        setNotice(`Saved ${result.value.mealCount} meal(s), ${result.value.activityCount} activity/activities, and ${result.value.productCount} food product(s)${result.value.templateSaved ? "; saved meal template created" : ""}.`);
        setDraft(null); setText(""); setTemplateMealIndex(null); setTemplateName(""); router.refresh();
      } catch { setError("Could not save the approved entries. Try again."); }
      finally { saveLock.current = false; }
    });
  }
  return <section aria-labelledby="quick-entry-heading" className="space-y-4"><Card className="border-primary/25"><CardHeader><CardTitle id="quick-entry-heading">AI Quick Entry</CardTitle><p className="text-sm text-muted-foreground">Describe meals or activities in Polish or English. Analyze creates an editable draft for {date}; only approval saves entries.</p></CardHeader><CardContent className="space-y-4">
    <div className="space-y-2"><Label htmlFor="quick-entry-text">What did you eat or do?</Label><Textarea id="quick-entry-text" value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={4} placeholder="Zjadłem 150 g ryżu i 100 g kurczaka. Pobiegłem 5 km w 30 min." disabled={analyzing || saving} /><p className="text-xs text-muted-foreground">{text.length}/2000 characters · No entry is saved during analysis.</p></div>
    <Button type="button" onClick={analyze} disabled={analyzing || saving || text.trim().length < 3}>{analyzing ? "Analyzing…" : "Analyze"}</Button>
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="rounded-md bg-muted p-3 text-sm">{notice}</p>}
  </CardContent></Card>
  {draft && <div className="space-y-5"><div><h3 className="text-xl font-semibold">Review draft</h3><p className="text-sm text-muted-foreground">Correct missing or estimated values, remove unwanted entries, then approve. Entries will be saved to {date}.</p></div>
    {draft.mentionedDate && draft.mentionedDate !== date && <p role="alert" className="rounded-md border border-destructive/50 p-3 text-sm">The text mentions {draft.mentionedDate}. This draft still targets {date}; navigate to another journal date before analyzing again if needed.</p>}
    {draft.assumptions.length > 0 && <div className="rounded-md bg-muted p-3 text-sm"><strong>Assumptions</strong><ul className="mt-1 list-inside list-disc">{draft.assumptions.map((message, index) => <li key={index}>{message}</li>)}</ul></div>}
    {draft.warnings.length > 0 && <div className="rounded-md bg-muted p-3 text-sm"><strong>Warnings</strong><ul className="mt-1 list-inside list-disc">{draft.warnings.map((message, index) => <li key={index}>{message}</li>)}</ul></div>}
    {draft.clarificationNeeds.length > 0 && <div className="rounded-md bg-muted p-3 text-sm"><strong>Needs review</strong><ul className="mt-1 list-inside list-disc">{draft.clarificationNeeds.map((message, index) => <li key={index}>{message}</li>)}</ul></div>}
    {draft.meals.map((meal, index) => <DraftMealEditor key={`meal-${index}`} meal={meal} index={index} onChange={(changed) => setDraft((current) => current && { ...current, meals: current.meals.map((entry, i) => i === index ? changed : entry) })} onRemove={() => { setDraft((current) => current && { ...current, meals: current.meals.filter((_, i) => i !== index) }); setTemplateMealIndex((current) => current === index ? null : current !== null && current > index ? current - 1 : current); }} />)}
    {draft.meals.length > 0 && <Card><CardHeader><CardTitle>Optional saved meal template</CardTitle><p className="text-sm text-muted-foreground">Choose a reviewed meal to save with the same approval. Existing templates are never overwritten.</p></CardHeader><CardContent className="space-y-3"><div className="space-y-1"><Label htmlFor="quick-entry-template-meal">Meal to save</Label><select id="quick-entry-template-meal" className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={templateMealIndex ?? ""} onChange={(event) => { const value = event.target.value; setTemplateMealIndex(value === "" ? null : Number(value)); if (value !== "") setTemplateName(draft.meals[Number(value)]?.name ?? ""); }}><option value="">Do not save a template</option>{draft.meals.map((meal, index) => <option value={index} key={index}>{meal.name || `Meal ${index + 1}`}</option>)}</select></div>{templateMealIndex !== null && <div className="space-y-1"><Label htmlFor="quick-entry-template-name">Template name</Label><Input id="quick-entry-template-name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} maxLength={120} /></div>}</CardContent></Card>}
    <datalist id="quick-entry-units"><option value="g"/><option value="kg"/><option value="ml"/><option value="l"/><option value="piece"/><option value="slice"/><option value="serving"/></datalist>
    {draft.activities.map((activity, index) => <DraftActivityEditor key={`activity-${index}`} activity={activity} index={index} onChange={(changed) => setDraft((current) => current && { ...current, activities: current.activities.map((entry, i) => i === index ? changed : entry) })} onRemove={() => setDraft((current) => current && { ...current, activities: current.activities.filter((_, i) => i !== index) })} />)}
    <p className="text-sm text-muted-foreground">{draft.meals.flatMap((meal) => meal.items).filter((item) => item.saveToLibrary).length} ingredient(s) selected to add as estimates. Selected existing products are linked only after approval.</p><div className="flex flex-wrap gap-2"><Button type="button" onClick={approve} disabled={saving || analyzing || draft.meals.length + draft.activities.length === 0}>{saving ? "Saving…" : `Approve ${draft.meals.length + draft.activities.length} entries${draft.meals.flatMap((meal) => meal.items).some((item) => item.saveToLibrary) ? " and save selected foods" : ""}`}</Button><Button type="button" variant="outline" onClick={() => setDraft(null)} disabled={saving}>Discard draft</Button></div>
  </div>}
  </section>;
}
