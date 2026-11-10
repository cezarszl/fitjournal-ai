"use client";

import { createContext, useContext } from "react";
import { copyFor } from "./shared";
import type { CopyKey, CopyValues, Locale } from "./shared";

export const LocaleContext = createContext<Locale>("pl");

export function useCopy() {
  const locale = useContext(LocaleContext);
  return (key: CopyKey, values?: CopyValues) => copyFor(locale, key, values);
}
