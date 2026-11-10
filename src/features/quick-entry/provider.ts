import "server-only";

import type { EntryDraft } from "./draft-schema";
import { mockAnalyze } from "./mock-provider";

export interface DraftProvider { analyze(text: string, selectedDate: string): Promise<unknown> }

export function configuredProvider(): DraftProvider {
  const mode = process.env.AI_PROVIDER || "mock";
  if (mode === "mock") return { analyze: async (text, date) => mockAnalyze(text, date) };
  if (mode === "openai") return { analyze: async (text, date): Promise<EntryDraft> => {
    const { analyzeWithOpenAI } = await import("./real-provider");
    return analyzeWithOpenAI(text, date);
  } };
  throw new Error("AI_PROVIDER must be mock or openai");
}
