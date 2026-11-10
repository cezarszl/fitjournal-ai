import { describe, expect, it } from "vitest";
import { classifyOpenAIError, estimateOpenAIUsageCost, openAIUsageLogEvent } from "./openai-usage";

describe("OpenAI usage reporting", () => {
  it("estimates cost with cached input at the model's published rate", () => {
    expect(estimateOpenAIUsageCost("gpt-5.4-mini", {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
      input_tokens_details: { cached_tokens: 200_000 },
    })).toBe("5.11500000");
  });

  it("does not invent a price for an unknown configured model", () => {
    expect(estimateOpenAIUsageCost("custom-model", { input_tokens: 1, output_tokens: 1 })).toBeNull();
  });

  it("logs only usage metadata, duration, and estimate", () => {
    const event = openAIUsageLogEvent("gpt-5.4-mini", { input_tokens: 10, output_tokens: 4 }, 152.6);
    expect(event).toEqual({ event: "quick_entry.openai.complete", model: "gpt-5.4-mini", inputTokens: 10, cachedInputTokens: null, outputTokens: 4, approximateUsd: "0.00002550", durationMs: 153 });
    expect(JSON.stringify(event)).not.toMatch(/journal text|OPENAI_API_KEY|secret/i);
  });
});

describe("OpenAI provider errors", () => {
  it("separates rate limits from credit and billing errors", () => {
    expect(classifyOpenAIError(429, "rate_limit_exceeded").code).toBe("RATE_LIMIT");
    expect(classifyOpenAIError(429, "insufficient_quota").code).toBe("QUOTA");
    expect(classifyOpenAIError(402, null).code).toBe("QUOTA");
  });

  it("reports rejected credentials and unavailable models clearly", () => {
    expect(classifyOpenAIError(401, "invalid_api_key").code).toBe("AUTH");
    expect(classifyOpenAIError(404, "model_not_found").code).toBe("MODEL");
  });
});
