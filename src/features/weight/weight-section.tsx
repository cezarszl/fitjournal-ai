"use client";

import { useContext, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import type { WeightView } from "@/features/journal/service";
import { deleteWeightAction } from "./actions";
import { WeightForm } from "./weight-form";
import { LocaleContext, useCopy } from "@/i18n/copy";
import { formatDate, formatNumber, localizeMessage } from "@/i18n/shared";
import { EmptyState } from "@/components/dashboard/empty-state";
import { SectionHeader } from "@/components/dashboard/page-header";
import { Scale } from "lucide-react";

export function WeightSection({ date, weight, history, historyError }: { date: string; weight: WeightView | null; history: WeightView[]; historyError?: string }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const number = (value: string) => formatNumber(value, locale, { maximumFractionDigits: 2 });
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
        if (!result.ok) { setError(localizeMessage(locale, result.error.message)); return; }
        setNotice(t("Weight entry deleted.")); router.refresh();
      } catch { setError(t("Could not delete the weight entry. Try again.")); }
    });
  }
  return <section className="min-w-0 space-y-4" aria-labelledby="weight-heading">
    <SectionHeader id="weight-heading" title={t("Body weight")} description={t("One entry per calendar day")} action={<Button className="min-h-11 w-full sm:w-auto" onClick={() => { setNotice(""); setEditing(true); }} variant={weight ? "outline" : "default"}>{weight ? t("Edit weight") : t("Record weight")}</Button>} />
    {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}{notice && <p role="status" className="text-sm">{notice}</p>}
    {editing && <WeightForm date={date} weight={weight ?? undefined} onDone={(saved) => { setEditing(false); if (saved) setNotice(t("Weight saved.")); }} />}
    {weight ? <Card className="rounded-2xl shadow-sm"><CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5"><div className="min-w-0"><p className="text-3xl font-semibold tabular-nums">{number(weight.weightKg)} <span className="text-base font-normal text-muted-foreground">kg</span></p>{weight.notes && <p className="mt-2 break-words text-sm text-muted-foreground">{weight.notes}</p>}</div><AlertDialog><AlertDialogTrigger asChild><Button className="min-h-10 shrink-0" size="sm" variant="destructive" disabled={pending}>{t("Delete")}</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{t("Delete this weight entry?")}</AlertDialogTitle><AlertDialogDescription>{t("This removes the weight recorded for {date}. Other journal entries remain.", { date })}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{t("Cancel")}</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={pending} onClick={remove}>{t("Delete weight")}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog></CardContent></Card> : <EmptyState icon={<Scale className="size-5" />} title={t("No weight recorded for this day")} description={t("Record your weight to track changes over time.")} />}
    <Card className="rounded-2xl shadow-sm"><CardHeader className="px-4 pt-4 sm:px-5 sm:pt-5"><CardTitle className="text-lg">{t("Recent weight history")}</CardTitle></CardHeader><CardContent className="px-4 pb-4 sm:px-5 sm:pb-5">{historyError ? <p role="alert" className="text-sm text-destructive">{historyError}</p> : history.length === 0 ? <p className="text-sm text-muted-foreground">{t("No weight history yet.")}</p> : <ol className="divide-y text-sm">{history.map((entry) => <li key={entry.id} className="flex justify-between gap-3 py-2 first:pt-0 last:pb-0"><span>{formatDate(entry.date, locale)}</span><span className="font-medium tabular-nums">{number(entry.weightKg)} kg</span></li>)}</ol>}</CardContent></Card>
  </section>;
}
