"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocaleAction } from "./actions";
import { useCopy } from "./copy";

export function LocaleSwitcher() {
  const locale = useLocale();
  const t = useCopy();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function select(next: "pl" | "en" | "de") {
    if (next === locale || pending) return;
    startTransition(async () => {
      await setLocaleAction(next);
      router.refresh();
    });
  }
  return <div role="group" aria-label={t("Switch language")} className="inline-flex rounded-md border p-0.5 text-xs">
    {(["pl", "en", "de"] as const).map((item) => <button key={item} type="button" aria-pressed={locale === item} disabled={pending} onClick={() => select(item)} className={`min-w-9 rounded px-2 py-1.5 font-semibold ${locale === item ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}>
      {item.toUpperCase()}<span className="sr-only"> · {t(item === "pl" ? "Polish" : item === "de" ? "German" : "English")}</span>
    </button>)}
  </div>;
}
