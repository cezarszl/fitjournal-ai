"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "next-intl";
import { Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/i18n/copy";
import { type Locale, copyText } from "@/i18n/shared";

const STRAVA_AUTHORIZATION_ORIGIN = "https://www.strava.com";
const STRAVA_AUTHORIZATION_PATH = "/oauth/authorize";

function trustedAuthorizationUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.origin !== STRAVA_AUTHORIZATION_ORIGIN || url.pathname !== STRAVA_AUTHORIZATION_PATH) return null;
    if (url.searchParams.get("response_type") !== "code" || !url.searchParams.get("client_id") || !url.searchParams.get("state")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** POST same-origin for session/CSRF checks; navigate only to Strava's fixed OAuth endpoint. */
export async function initiateStravaAuthorization(
  fetcher: typeof fetch = fetch,
  navigate: (url: string) => void = (url) => window.location.assign(url),
): Promise<boolean> {
  try {
    const response = await fetcher("/api/strava/connect", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: "{}",
    });
    if (!response.ok) return false;
    const body: unknown = await response.json();
    const url = body && typeof body === "object" ? trustedAuthorizationUrl((body as { authorizationUrl?: unknown }).authorizationUrl) : null;
    if (!url) return false;
    navigate(url);
    return true;
  } catch {
    return false;
  }
}

export function StravaConnectButton() {
  const t = useCopy();
  const locale = useLocale() as Locale;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const navigated = await initiateStravaAuthorization();
    if (!navigated) {
      setError(copyText(locale, "Strava authorization could not be started. Check the configuration and try again."));
      setBusy(false);
    }
  }

  return <div className="space-y-2">
    <form method="post" action="/api/strava/connect" onSubmit={submit}>
      <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={busy}>
        <Link2 aria-hidden="true" />{busy ? t("Connecting…") : t("Connect Strava account")}
      </Button>
    </form>
    {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
  </div>;
}
