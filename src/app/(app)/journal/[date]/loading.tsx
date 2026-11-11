import { getLocale } from "next-intl/server";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";

export default async function Loading() { const locale = parseLocale(await getLocale()); const t = (key: Parameters<typeof copyFor>[1]) => copyFor(locale, key); return <main className="mx-auto max-w-5xl p-6"><h1 className="text-2xl font-semibold">{t("Loading journal…")}</h1></main>; }
