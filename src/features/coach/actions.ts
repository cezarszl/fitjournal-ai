"use server";
import { z } from "zod";
import { calendarDateSchema } from "@/lib/dates/calendar-date";
import { journal } from "@/features/journal/server";
import { goals } from "@/features/goals/server";
import { statistics } from "@/features/statistics/server";
import { coachFeedbackSchema, coachRequestSchema } from "./schema";
import { serializeDailyCoachInput, serializeWeeklyCoachInput } from "./data";
import { coachMode, createCoachFeedback } from "./provider";
import { ProviderError } from "@/features/quick-entry/provider-error";
import type { DailyJournal } from "@/features/journal/service";
import type { StatisticsDashboardData } from "@/features/statistics/aggregate";
import { requireOwner } from "@/lib/auth-owner";

export async function analyzeCoachAction(kind: "daily" | "weekly", raw: unknown) {
  try { await requireOwner(); } catch { return { ok: false as const, error: "Sign in to continue." }; }
  const parsed = coachRequestSchema.safeParse(raw);
  if (!parsed.success || !calendarDateSchema.safeParse(parsed.data?.date).success || !z.enum(["daily", "weekly"]).safeParse(kind).success) return { ok: false as const, error: "Choose a valid journal date and language." };
  try {
    const [goalResult, inputResult] = kind === "daily"
      ? await Promise.all([goals.get(), journal.getDailyJournal({ date: parsed.data.date })])
      : await Promise.all([goals.get(), statistics.getDashboardEndingOn("7d", parsed.data.date)]);
    if (!goalResult.ok) return { ok: false as const, error: goalResult.error.message };
    if (!inputResult.ok) return { ok: false as const, error: inputResult.error.message };
    const input = kind === "daily"
      ? serializeDailyCoachInput(inputResult.value as DailyJournal, goalResult.value)
      : serializeWeeklyCoachInput(inputResult.value as StatisticsDashboardData, goalResult.value);
    if (JSON.stringify(input).length > 20_000) return { ok: false as const, error: "The journal data is too large to analyze." };
    const mode = coachMode();
    const result = coachFeedbackSchema.safeParse(await createCoachFeedback(input, parsed.data.language, kind));
    if (!result.success) return { ok: false as const, error: "The AI response was invalid. Please try again." };
    return { ok: true as const, value: { kind, date: parsed.data.date, mode, feedback: result.data } };
  } catch (error) { return { ok: false as const, error: error instanceof ProviderError ? error.message : "Analysis could not be completed. Check AI_PROVIDER configuration." }; }
}
