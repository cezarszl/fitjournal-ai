import { describe, expect, it } from "vitest";
import { authConfigurationError, PRODUCTION_AUTH_URL } from "./auth-config";

describe("production authentication configuration", () => {
  it("accepts the canonical production origin with a sufficiently long secret", () => {
    expect(authConfigurationError({ NODE_ENV: "production", BETTER_AUTH_URL: PRODUCTION_AUTH_URL, BETTER_AUTH_SECRET: "x".repeat(32) })).toBeNull();
  });

  it("rejects missing/short secrets and any noncanonical production origin", () => {
    expect(authConfigurationError({ NODE_ENV: "production", BETTER_AUTH_URL: PRODUCTION_AUTH_URL })).toContain("BETTER_AUTH_SECRET");
    expect(authConfigurationError({ NODE_ENV: "production", BETTER_AUTH_URL: "https://evil.example", BETTER_AUTH_SECRET: "x".repeat(32) })).toContain("canonical");
  });

  it("does not impose production URLs on local development", () => {
    expect(authConfigurationError({ NODE_ENV: "development", BETTER_AUTH_URL: "http://localhost:3000" })).toBeNull();
  });
});
