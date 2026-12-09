"use client";

import { useContext, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formErrorText } from "@/features/journal/form-error";
import type { WeightView } from "@/features/journal/service";
import { saveWeightAction } from "./actions";
import { adaptWeightForm, type WeightFormInput } from "./form-adapter";
import { useCopy } from "@/i18n/copy";
import { LocaleContext } from "@/i18n/copy";
import { normalizeDecimalInput } from "@/lib/validation/decimal-input";

export function WeightForm({ date, weight, onDone }: { date: string; weight?: WeightView; onDone: (saved?: boolean) => void }) {
  const t = useCopy();
  const locale = useContext(LocaleContext);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const submitting = useRef(false);
  const [weightKg, setWeightKg] = useState(weight?.weightKg ?? "");
  const [notes, setNotes] = useState(weight?.notes ?? "");
  const [error, setError] = useState("");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError("");
    const input: WeightFormInput = { id: weight?.id, date, weightKg, notes };
    const checked = adaptWeightForm(input, locale);
    if (!checked.ok) { setError(formErrorText(checked.error, locale)); return; }
    submitting.current = true;
    startTransition(async () => {
      try {
        const result = await saveWeightAction({ ...input, weightKg: normalizeDecimalInput(input.weightKg, locale) });
        if (!result.ok) { setError(formErrorText(result.error, locale)); return; }
        router.refresh(); onDone(true);
      } catch { setError(t("Could not save the weight entry. Check your connection and try again.")); }
      finally { submitting.current = false; }
    });
  }
  return <Card className="border-primary/30"><CardHeader><CardTitle>{weight ? t("Edit body weight") : t("Record body weight")}</CardTitle></CardHeader><CardContent>
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="max-w-xs space-y-2"><Label htmlFor="weight-kg">{t("Body weight (kg)")}</Label><Input id="weight-kg" inputMode="decimal" value={weightKg} onChange={(event) => setWeightKg(event.target.value)} placeholder="72.50" required disabled={pending} /></div>
      <div className="space-y-2"><Label htmlFor="weight-notes">{t("Notes (optional)")}</Label><Textarea id="weight-notes" value={notes} onChange={(event) => setNotes(event.target.value)} disabled={pending} /></div>
      {error && <p role="alert" className="whitespace-pre-line text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={pending}>{pending ? t("Saving…") : t("Save weight")}</Button><Button type="button" variant="outline" onClick={() => onDone()} disabled={pending}>{t("Cancel")}</Button></div>
    </form>
  </CardContent></Card>;
}
