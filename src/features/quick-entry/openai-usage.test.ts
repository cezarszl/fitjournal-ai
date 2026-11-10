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
    const event = openAIUsageLogEvent("gpt-5.4-mini", { input_tokens: 10, output_tokens: 40, total_tokens: 50, output_tokens_details: { reasoning_tokens: 28 } }, 152.6, { event: "quick_entry.openai.incomplete", status: "incomplete", incompleteReason: "max_output_tokens" });
    expect(event).toEqual({ event: "quick_entry.openai.incomplete", model: "gpt-5.4-mini", status: "incomplete", incompleteReason: "max_output_tokens", inputTokens: 10, cachedInputTokens: null, outputTokens: 40, reasoningTokens: 28, totalTokens: 50, approximateUsd: "0.00018750", durationMs: 153 });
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
