import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { DemoStateProvider } from "@/features/demo/demo-state";
import { localeCookieName, parseLocale } from "@/i18n/request";

export default async function DemoLayout({ children }: { children: ReactNode }) {
  const savedLocale = (await cookies()).get(localeCookieName)?.value;
  const initialLocale = savedLocale ? parseLocale(savedLocale) : "de";
  return <DemoStateProvider initialLocale={initialLocale}>{children}</DemoStateProvider>;
}
