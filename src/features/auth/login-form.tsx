"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Activity, Eye, EyeOff } from "lucide-react";
import { useCopy } from "@/i18n/copy";
import { LocaleSwitcher } from "@/i18n/locale-switcher";
import { authClient } from "@/lib/auth-client";
import { classifyLoginError, type LoginErrorKind } from "./login-error";
import { DemoEntryLink } from "@/features/demo/demo-entry-link";

export function LoginForm() {
  const t = useCopy();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<LoginErrorKind | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  function submit(formData: FormData) {
    setError(null);
    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    const password = String(formData.get("password") ?? "");
    startTransition(async () => {
      try {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) { setError(classifyLoginError(result.error)); return; }
        router.replace("/");
        router.refresh();
      } catch { setError("unavailable"); }
    });
  }
  return <section className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-lg sm:p-8">
    <div className="mb-8 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><Activity aria-hidden="true" className="size-5" /></span><div><p className="font-bold tracking-tight">FitJournal <span className="text-primary">AI</span></p><p className="text-sm text-muted-foreground">{t("Owner sign in")}</p></div></div>
      <LocaleSwitcher />
    </div>
    <h1 className="text-2xl font-semibold tracking-tight">{t("Welcome back")}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{t("Sign in to your personal journal.")}</p>
    <form action={submit} className="mt-7 space-y-5">
      <div className="space-y-2"><label className="text-sm font-medium" htmlFor="email">{t("Email")}</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={254} className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
      <div className="space-y-2"><label className="text-sm font-medium" htmlFor="password">{t("Password")}</label><div className="relative"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" required maxLength={128} className="min-h-11 w-full rounded-lg border border-input bg-background px-3 pr-12 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" /><button type="button" aria-label={t(showPassword ? "Hide password" : "Show password")} onClick={() => setShowPassword((show) => !show)} className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{t(error === "credentials" ? "Email or password is incorrect. Try again." : error === "origin" ? "Open the app using its configured address and try again." : error === "rateLimited" ? "Too many sign-in attempts. Wait a little and try again." : "Sign-in is temporarily unavailable. Try again later.")}</p>}
      <button type="submit" disabled={pending} className="min-h-11 w-full rounded-lg bg-primary px-4 font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60">{pending ? t("Signing in…") : t("Sign in")}</button>
    </form>
    <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true"><span className="h-px flex-1 bg-border" /><span>{t("or")}</span><span className="h-px flex-1 bg-border" /></div>
    <DemoEntryLink />
  </section>;
}
