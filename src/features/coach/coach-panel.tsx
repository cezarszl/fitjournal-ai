"use client";
import { useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { analyzeCoachAction } from "./actions";
import type { CoachFeedback } from "./schema";
import { useCopy } from "@/i18n/copy";
import { SectionHeader } from "@/components/dashboard/page-header";
import { Sparkles } from "lucide-react";
import type { Locale } from "@/i18n/shared";

type Result = { kind: "daily" | "weekly"; mode: "mock" | "openai"; feedback: CoachFeedback };

export function CoachPanel({ date }: { date: string }) {
  const locale = useLocale() as Locale;
  const t = useCopy();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function run(kind: "daily" | "weekly") {
    setError("");
    setResult(null);
    startTransition(async () => {
      const response = await analyzeCoachAction(kind, { date, language: locale });
      if (response.ok) setResult(response.value);
      else setError(t(response.error as never));
    });
  }

  const sections: [string, string[]][] = result ? [
    ["Positive observations", result.feedback.positiveObservations],
    ["Possible gaps", result.feedback.possibleGaps],
    ["Suggestions", result.feedback.suggestions],
    ["Data limitations", result.feedback.dataLimitations],
  ] : [];

  return <section className="space-y-3" aria-labelledby="coach-heading">
    <SectionHeader id="coach-heading" title={t("AI Coach")} description={t("Analysis runs only when requested. Results are not saved.")} />
    <Card className="overflow-hidden rounded-2xl border-primary/20 shadow-sm"><CardContent className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm">{t("Response language")}: {t(locale === "pl" ? "Polish" : locale === "de" ? "German" : "English")}</p>
        <Button className="min-h-11" type="button" disabled={pending} onClick={() => run("daily")}>{pending ? t("Analyzing…") : <><Sparkles aria-hidden="true" className="mr-2 size-4" />{t("Analyze day")}</>}</Button>
        <Button className="min-h-11" type="button" variant="outline" disabled={pending} onClick={() => run("weekly")}>{pending ? t("Analyzing…") : t("Analyze 7-day week ending {date}", { date })}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("Provider mode is configured by AI_PROVIDER; OpenAI requests may incur API charges.")}</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {result && <article aria-live="polite" className="space-y-3 border-t pt-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">{result.kind === "daily" ? t("Day · {date}", { date }) : t("Week ending · {date}", { date })} · {result.mode === "mock" ? t("MOCK MODE") : t("OpenAI analysis")}</p>
        <h3 className="font-medium">{result.feedback.summary}</h3>
        {sections.filter(([, items]) => items.length > 0).map(([label, items]) => <div key={label}><h4 className="text-sm font-medium">{t(label as never)}</h4><ul className="list-disc pl-5 text-sm text-muted-foreground">{items.map((item, index) => <li key={index}>{item}</li>)}</ul></div>)}
      </article>}
    </CardContent></Card>
  </section>;
}
