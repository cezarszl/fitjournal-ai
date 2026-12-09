import { afterEach, describe, expect, it } from "vitest";
import OpenAI from "openai";
import { analyzeWithOpenAI, classifyOpenAIException, readParsedResponse, systemPromptForLocale } from "./real-provider";
import { ProviderError } from "./provider-error";

const originalKey = process.env.OPENAI_API_KEY;
afterEach(() => { if (originalKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalKey; });

describe("real provider configuration", () => {
  it("fails before any network request when the API key is absent", async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(analyzeWithOpenAI("Ate rice", "2026-07-08")).rejects.toEqual(new ProviderError("CONFIG", "Set OPENAI_API_KEY on the server before enabling OpenAI mode."));
  });

  it("returns a successfully parsed structured draft", () => {
    const draft = { meals: [], activities: [], assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };
    expect(readParsedResponse({ status: "completed", output_parsed: draft })).toBe(draft);
  });

  it("requests Polish, English, or German explanations while retaining extraction and nutrition rules", () => {
    const polish = systemPromptForLocale("pl");
    const english = systemPromptForLocale("en");
    const german = systemPromptForLocale("de");
    expect(polish).toContain("Write user-facing warning, assumption, and clarification text in Polish.");
    expect(english).toContain("Write user-facing warning, assumption, and clarification text in English.");
    expect(german).toContain("Write user-facing warning, assumption, and clarification text in German.");
    for (const prompt of [polish, english, german]) {
      expect(prompt).toContain("estimate kcal, protein, carbohydrates and fat for the FULL consumed amount");
      expect(prompt).toContain("Never infer unmentioned entries");
      expect(prompt).toContain("explicit user approval");
    }
  });

  it("classifies token exhaustion as an incomplete response with specific guidance", () => {
    expect(() => readParsedResponse({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output_parsed: null }))
      .toThrow(new ProviderError("INCOMPLETE", "The AI ran out of response tokens before completing the draft. Try one meal or activity at a time."));
  });

  it("classifies a missing parsed payload separately from an incomplete response", () => {
    expect(() => readParsedResponse({ status: "completed", output_parsed: null }))
      .toThrow(expect.objectContaining({ code: "MALFORMED" }));
  });

  it("does not describe a provider failure as token exhaustion or timeout", () => {
    expect(() => readParsedResponse({ status: "failed", output_parsed: null }))
      .toThrow(expect.objectContaining({ code: "UNAVAILABLE" }));
  });

  it("keeps a transport timeout distinct from incomplete output", () => {
    const timeout = classifyOpenAIException(new OpenAI.APIConnectionTimeoutError());
    expect(timeout).toMatchObject({ code: "TIMEOUT", message: "The AI request timed out. Please try again." });
  });
});
