import Decimal from "decimal.js";

// USD per million tokens, checked against the model pricing page. Unknown
// configured models intentionally have no estimate rather than a false cost.
const PRICING: Record<string, { input: string; cachedInput: string; output: string }> = {
  "gpt-5.4-mini": { input: "0.75", cachedInput: "0.075", output: "4.50" },
  "gpt-5.4-mini-2026-03-17": { input: "0.75", cachedInput: "0.075", output: "4.50" },
};

export interface OpenAIUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens?: number;
  input_tokens_details?: { cached_tokens?: number };
  output_tokens_details?: { reasoning_tokens?: number };
}

export function estimateOpenAIUsageCost(model: string, usage: OpenAIUsage): string | null {
  const price = PRICING[model];
  if (!price || !Number.isSafeInteger(usage.input_tokens) || !Number.isSafeInteger(usage.output_tokens)) return null;
  const cached = Math.min(Math.max(usage.input_tokens, 0), Math.max(usage.input_tokens_details?.cached_tokens ?? 0, 0));
  const uncached = Math.max(usage.input_tokens - cached, 0);
  const cost = new Decimal(uncached).mul(price.input)
    .plus(new Decimal(cached).mul(price.cachedInput))
    .plus(new Decimal(Math.max(usage.output_tokens, 0)).mul(price.output))
    .div(1_000_000);
  return cost.toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toFixed(8);
}

export function openAIUsageLogEvent(
  model: string,
  usage: OpenAIUsage | null,
  durationMs: number,
  metadata: string | { event?: string; status?: string | null; incompleteReason?: string | null } = {},
) {
  const details = typeof metadata === "string" ? { event: metadata } : metadata;
  return {
    event: details.event ?? "quick_entry.openai.complete",
    model,
    status: details.status ?? null,
    incompleteReason: details.incompleteReason ?? null,
    inputTokens: usage?.input_tokens ?? null,
    cachedInputTokens: usage?.input_tokens_details?.cached_tokens ?? null,
    outputTokens: usage?.output_tokens ?? null,
    reasoningTokens: usage?.output_tokens_details?.reasoning_tokens ?? null,
    totalTokens: usage?.total_tokens ?? null,
    approximateUsd: usage ? estimateOpenAIUsageCost(model, usage) : null,
    durationMs: Math.max(0, Math.round(durationMs)),
  };
}

export function classifyOpenAIError(status: number | undefined, code: string | null | undefined): { code: "AUTH" | "QUOTA" | "RATE_LIMIT" | "MODEL" | "UNAVAILABLE"; message: string } {
  if (status === 401 || status === 403) return { code: "AUTH", message: "The API key was rejected. Check the server configuration." };
  if (status === 402 || ["insufficient_quota", "billing_hard_limit_reached", "billing_not_active", "organization_usage_limit_exceeded"].includes(code ?? "")) {
    return { code: "QUOTA", message: "OpenAI API credits or billing are unavailable. Check the API project's billing and usage limits." };
  }
  if (status === 429) return { code: "RATE_LIMIT", message: "The OpenAI API rate limit was reached. Wait briefly before trying again." };
  if (status === 404 || code === "model_not_found") return { code: "MODEL", message: "The configured model is unavailable to this API project. Check its model access and configuration." };
  return { code: "UNAVAILABLE", message: "The AI service is unavailable. Try again later." };
}
