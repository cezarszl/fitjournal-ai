import { afterEach, describe, expect, it } from "vitest";
import { configuredProvider } from "./provider";

const original = process.env.AI_PROVIDER;
afterEach(() => { if (original === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = original; });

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
});
