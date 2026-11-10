import "server-only";

import type { Locale } from "@/i18n/shared";
import { mockAnalyze } from "./mock-provider";

export interface DraftProvider { analyze(text: string, selectedDate: string, locale?: Locale): Promise<unknown> }

export function configuredProvider(): DraftProvider {
  const mode = process.env.AI_PROVIDER || "mock";
  if (mode === "mock") return { analyze: async (text, date, locale) => mockAnalyze(text, date, locale) };
  if (mode === "openai") return { analyze: async (text, date, locale = "en") => {
    const { analyzeWithOpenAI } = await import("./real-provider");
    return analyzeWithOpenAI(text, date, locale);
  } };
  throw new Error("AI_PROVIDER must be mock or openai");
}
