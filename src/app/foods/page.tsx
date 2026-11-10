import { Card, CardContent } from "@/components/ui/card";
import { FoodLibrary } from "@/features/foods/food-library";
import { foodLibrary } from "@/features/foods/server";
import { SectionNavigation } from "@/features/journal/section-navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";
import { getLocale } from "next-intl/server";
import { copyFor } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";

export const dynamic = "force-dynamic";
export default async function FoodsPage() {
  const [products, templates, zone, localeValue] = await Promise.all([foodLibrary.listProducts(), foodLibrary.listTemplates(), localTimeZone(), getLocale()]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1]) => copyFor(locale, key);
  const error = !products.ok ? products.error.message : !templates.ok ? templates.error.message : null;
  const productRows = products.ok ? products.value : [];
  const templateRows = templates.ok ? templates.value : [];
  return <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6"><header><p className="text-sm font-medium tracking-wide text-primary">FITJOURNAL AI</p><h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{t("Food library & saved meals")}</h1><p className="mt-1 text-muted-foreground">{t("Your private product references and reusable meal snapshots.")}</p></header><SectionNavigation journalDate={todayInTimeZone(zone)} />{error ? <Card><CardContent role="alert" className="p-5">{error}</CardContent></Card> : <FoodLibrary products={productRows} templates={templateRows} />}</main>;
}
