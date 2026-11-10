import { afterEach, describe, expect, it } from "vitest";
import { analyzeWithOpenAI } from "./real-provider";
import { ProviderError } from "./provider-error";

const originalKey = process.env.OPENAI_API_KEY;
afterEach(() => { if (originalKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = originalKey; });

describe("real provider configuration", () => {
  it("fails before any network request when the API key is absent", async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(analyzeWithOpenAI("Ate rice", "2026-07-08")).rejects.toEqual(new ProviderError("CONFIG", "Set OPENAI_API_KEY on the server before enabling OpenAI mode."));
  });
});
