import { afterEach, describe, expect, it } from "vitest";
import { configuredProvider } from "./provider";
import { ProviderError } from "./provider-error";

const original = process.env.AI_PROVIDER;
const originalKey = process.env.OPENAI_API_KEY;
afterEach(() => {
  if (original === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = original;
  if (originalKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalKey;
});

describe("provider selection", () => {
  it("defaults to deterministic mock mode without an API key", async () => {
    delete process.env.AI_PROVIDER;
    const result = await configuredProvider().analyze("Ate 100 g banana.", "2026-07-08");
    expect(result).toMatchObject({ meals: [expect.objectContaining({ items: [expect.objectContaining({ isEstimate: true })] })] });
  });
  it("rejects an unknown mode rather than falling back to paid API access", () => {
    process.env.AI_PROVIDER = "unknown";
    expect(() => configuredProvider()).toThrow("AI_PROVIDER must be mock or openai");
  });
  it("selects the real provider in OpenAI mode and stops before networking without a key", async () => {
    process.env.AI_PROVIDER = "openai";
    delete process.env.OPENAI_API_KEY;
    await expect(configuredProvider().analyze("Ate 100 g banana.", "2026-07-08"))
      .rejects.toMatchObject<Partial<ProviderError>>({ code: "CONFIG" });
  });
});
