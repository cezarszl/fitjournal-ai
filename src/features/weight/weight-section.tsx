"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { WeightView } from "@/features/journal/service";
import { deleteWeightAction } from "./actions";
import { WeightForm } from "./weight-form";
import { LocaleContext, useCopy } from "@/i18n/copy";
import { useContext } from "react";
import { formatDate } from "@/i18n/shared";

export function WeightSection({ date, weight, history, historyError }: { date: string; weight: WeightView | null; history: WeightView[]; historyError?: string }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  function remove() {
    if (!weight) return;
    setError(""); setNotice("");
    startTransition(async () => {
      try {
        const result = await deleteWeightAction(weight.id, date);
        if (!result.ok) { setError(result.error.message); return; }
        setNotice(t("Weight entry deleted.")); router.refresh();
      } catch { setError(t("Could not delete the weight entry. Try again.")); }
    });
  }
  return <section className="space-y-4" aria-labelledby="weight-heading">
    <div className="flex items-center justify-between gap-4"><div><h2 id="weight-heading" className="text-2xl font-semibold">{t("Body weight")}</h2><p className="text-sm text-muted-foreground">{t("One entry per calendar day")}</p></div><Button onClick={() => { setNotice(""); setEditing(true); }} variant={weight ? "outline" : "default"}>{weight ? t("Edit weight") : t("Record weight")}</Button></div>
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing && <WeightForm date={date} weight={weight ?? undefined} onDone={(saved) => { setEditing(false); if (saved) setNotice(t("Weight saved.")); }} />}
    {weight ? <Card><CardContent className="flex items-start justify-between gap-3 p-5"><div><p className="text-3xl font-semibold tabular-nums">{weight.weightKg} <span className="text-base font-normal text-muted-foreground">kg</span></p>{weight.notes && <p className="mt-2 text-sm text-muted-foreground">{weight.notes}</p>}</div><AlertDialog><AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete this weight entry?")}</AlertDialogTitle><AlertDialogDescription>{t("This removes the weight recorded for {date}. Other journal entries remain.", { date })}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>{t("Delete weight")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></CardContent></Card> : <Card><CardContent className="py-8 text-center"><p className="font-medium">{t("No weight recorded for this day")}</p><p className="mt-1 text-sm text-muted-foreground">{t("Record your weight to track changes over time.")}</p></CardContent></Card>}
    <Card><CardHeader><CardTitle className="text-lg">{t("Recent weight history")}</CardTitle></CardHeader><CardContent>{historyError ? <p role="alert" className="text-sm text-destructive">{historyError}</p> : history.length === 0 ? <p className="text-sm text-muted-foreground">{t("No weight history yet.")}</p> : <ol className="divide-y text-sm">{history.map((entry) => <li key={entry.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span>{formatDate(entry.date, locale)}</span><span className="font-medium tabular-nums">{entry.weightKg} kg</span></li>)}</ol>}</CardContent></Card>
  </section>;
}
