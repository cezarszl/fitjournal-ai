import { Card, CardContent } from "@/components/ui/card";
import { FoodLibrary } from "@/features/foods/food-library";
import { foodLibrary } from "@/features/foods/server";
import { getLocale } from "next-intl/server";
import { copyFor, localizeMessage } from "@/i18n/shared";
import { parseLocale } from "@/i18n/request";
import { PageHeader } from "@/components/dashboard/page-header";

export const dynamic = "force-dynamic";
export default async function FoodsPage() {
  const [products, templates, localeValue] = await Promise.all([foodLibrary.listProducts(), foodLibrary.listTemplates(), getLocale()]);
  const locale = parseLocale(localeValue);
  const t = (key: Parameters<typeof copyFor>[1]) => copyFor(locale, key);
  const error = !products.ok ? products.error.message : !templates.ok ? templates.error.message : null;
  const productRows = products.ok ? products.value : [];
  const templateRows = templates.ok ? templates.value : [];
  return <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6"><PageHeader title={t("Food library & saved meals")} description={t("Your private product references and reusable meal snapshots.")} />{error ? <Card className="rounded-2xl border-border/80 shadow-sm"><CardContent role="alert" className="p-5 text-sm text-destructive">{localizeMessage(locale, error)}</CardContent></Card> : <FoodLibrary products={productRows} templates={templateRows} />}</main>;
}
