import { describe, expect, it } from "vitest";
import { assertLocalRequestHost, STRAVA_CALLBACK } from "./config";

describe("Strava local-only configuration", () => {
  it("pins the callback and rejects remote Host values", () => {
    expect(STRAVA_CALLBACK).toBe("http://localhost:3000/api/strava/callback");
    expect(() => assertLocalRequestHost("localhost:3000")).not.toThrow();
    expect(() => assertLocalRequestHost("example.com")).toThrow("localhost");
    expect(() => assertLocalRequestHost("127.0.0.1:3000")).toThrow("localhost");
  });
});
