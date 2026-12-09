import { afterEach, describe, expect, it } from "vitest";
import { mockCoachFeedback } from "./mock-provider";
import { coachFeedbackSchema } from "./schema";
import { createCoachFeedback } from "./provider";

describe("coach mock provider", () => {
  const previous = process.env.AI_PROVIDER;
  afterEach(() => { if (previous === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = previous; });
  it.each(["en", "pl", "de"] as const)("returns schema-valid %s feedback without a live provider", async (language) => {
    process.env.AI_PROVIDER = "mock";
    const feedback = await createCoachFeedback({ foodRecorded: false }, language, "daily");
    expect(coachFeedbackSchema.safeParse(feedback).success).toBe(true);
    expect(feedback.summary.length).toBeGreaterThan(0);
  });
  it("rejects malformed feedback and stays deterministic", () => {
    expect(coachFeedbackSchema.safeParse({ summary: "ok", unexpected: true }).success).toBe(false);
    expect(mockCoachFeedback({ foodRecorded: false }, "en")).toEqual(mockCoachFeedback({ foodRecorded: false }, "en"));
    expect(mockCoachFeedback({ foodRecorded: false }, "de").summary).toContain("Beispielauswertung");
  });
});
