import { describe, expect, it } from "vitest";
import vercelConfig from "../../../../../vercel.json";

describe("Vercel Strava queue consumer configuration", () => {
  it("registers the correct private queue trigger and bounded Node function duration", () => {
    const fn = vercelConfig.functions["src/app/api/queues/strava-sync/route.ts"];
    expect(fn.maxDuration).toBe(60);
    expect(fn.experimentalTriggers).toEqual([{ type: "queue/v2beta", topic: "fitjournal-strava-sync" }]);
  });
});
