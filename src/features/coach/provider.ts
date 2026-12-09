import "server-only";
import { mockCoachFeedback } from "./mock-provider";
import type { CoachFeedback } from "./schema";
export type CoachMode = "mock" | "openai";
export function coachMode(): CoachMode { const mode = process.env.AI_PROVIDER || "mock"; if (mode !== "mock" && mode !== "openai") throw new Error("AI_PROVIDER must be mock or openai"); return mode; }
export async function createCoachFeedback(input: unknown, language: "en" | "pl" | "de", kind: "daily" | "weekly"): Promise<CoachFeedback> {
  if (coachMode() === "mock") return mockCoachFeedback(input, language);
  const { analyzeCoachWithOpenAI } = await import("./real-provider");
  return analyzeCoachWithOpenAI(input, language, kind);
}
