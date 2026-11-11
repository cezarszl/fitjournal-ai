import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getDay: vi.fn(), getGoals: vi.fn(), getWeek: vi.fn(), createFeedback: vi.fn(),
  requireOwner: vi.fn(async () => ({ id: "owner" })),
}));
vi.mock("@/features/journal/server", () => ({ journal: { getDailyJournal: mocks.getDay } }));
vi.mock("@/features/goals/server", () => ({ goals: { get: mocks.getGoals } }));
vi.mock("@/features/statistics/server", () => ({ statistics: { getDashboardEndingOn: mocks.getWeek } }));
vi.mock("./provider", () => ({ coachMode: () => "mock", createCoachFeedback: mocks.createFeedback }));
vi.mock("@/lib/auth-owner", () => ({ requireOwner: mocks.requireOwner }));

import { analyzeCoachAction } from "./actions";

describe("coach analyze actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getGoals.mockResolvedValue({ ok: true, value: null });
    mocks.createFeedback.mockResolvedValue({ summary: "A review", positiveObservations: [], possibleGaps: [], suggestions: [], dataLimitations: [] });
    mocks.getDay.mockResolvedValue({ ok: true, value: { date: "2026-11-10", meals: [], activities: [], weight: null, totals: { calories: "0", proteinG: "0", carbsG: "0", fatG: "0" } } });
    mocks.getWeek.mockResolvedValue({ ok: true, value: { period: { startDate: "2026-11-04", endDate: "2026-11-10", dayCount: 7 }, coverage: { mealDays: 0, rangeDays: 7 }, averages: null, dailyNutrition: [], dailyActivity: [], weight: { measurements: [] }, activities: { sessionCount: 0, knownDurationMinutes: 0, byType: {}, runningDistanceKm: "0", averageRunningPace: null, pacedRuns: 0 } } });
  });
  it("reads the selected day and generates ephemeral feedback without any persistence path", async () => {
    const result = await analyzeCoachAction("daily", { date: "2026-11-10", language: "en" });
    expect(result.ok).toBe(true); expect(mocks.getDay).toHaveBeenCalledWith({ date: "2026-11-10" });
    expect(mocks.getGoals).toHaveBeenCalledOnce(); expect(mocks.createFeedback).toHaveBeenCalledOnce();
    expect(mocks.getWeek).not.toHaveBeenCalled();
  });
  it("does not call the coach provider for an anonymous request", async () => {
    mocks.requireOwner.mockRejectedValueOnce(new Error("Unauthorized"));
    const result = await analyzeCoachAction("daily", { date: "2026-11-10", language: "en" });
    expect(result.ok).toBe(false);
    expect(mocks.createFeedback).not.toHaveBeenCalled();
  });
  it("requests exactly seven calendar days ending on the selected date", async () => {
    await analyzeCoachAction("weekly", { date: "2026-11-10", language: "pl" });
    expect(mocks.getWeek).toHaveBeenCalledWith("7d", "2026-11-10");
    expect(mocks.createFeedback).toHaveBeenCalledWith(expect.objectContaining({ range: { startDate: "2026-11-04", endDate: "2026-11-10", days: 7 } }), "pl", "weekly");
    expect(mocks.getDay).not.toHaveBeenCalled();
  });
  it("rejects an invalid calendar date before reading data or calling a provider", async () => {
    const result = await analyzeCoachAction("daily", { date: "2026-02-30", language: "en" });
    expect(result.ok).toBe(false); expect(mocks.getDay).not.toHaveBeenCalled(); expect(mocks.createFeedback).not.toHaveBeenCalled();
  });
});
