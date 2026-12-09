"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLocaleAction } from "@/i18n/actions";
import { useCopy } from "@/i18n/copy";

export function DemoEntryLink() {
  const t = useCopy();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function enter() { startTransition(async () => { await setLocaleAction("de"); router.push("/demo"); }); }
  return <button type="button" onClick={enter} disabled={pending} className="flex min-h-12 w-full flex-col items-center justify-center rounded-lg border border-primary/30 bg-secondary/60 px-4 py-2 text-center font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">
    <span>{t("Try the demo")}</span><span className="text-xs font-normal text-muted-foreground">{t("No sign-in · sample data")}</span>
  </button>;
}
