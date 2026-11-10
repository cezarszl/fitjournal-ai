import { describe, expect, it } from "vitest";
import { paceForSecondsAndMeters, toActivityView } from "./format";
import { stravaActivitySchema } from "./schema";

describe("Strava activity formatting", () => {
  it("converts distance, duration, pace and local date without changing the source instant", () => {
    const activity = stravaActivitySchema.parse({ id: 42, name: "Morning run", type: "Run", sport_type: "Run", start_date: "2026-03-29T00:30:00Z", distance: 5000, moving_time: 1500, elapsed_time: 1600, total_elevation_gain: 12.4 });
    const view = toActivityView(activity);
    expect(view.id).toBe("42"); expect(view.distanceKm).toBe("5.00"); expect(view.pace).toBe("5:00");
    expect(view.movingTime).toBe("25m 00s"); expect(view.elapsedTime).toBe("26m 40s");
    expect(view.berlinDate).toBe("2026-03-29"); expect(view.berlinTime).toBe("01:30"); expect(view.startDate).toBe("2026-03-29T00:30:00Z");
  });

  it("rounds pace and excludes missing, zero, and invalid inputs", () => {
    expect(paceForSecondsAndMeters(1799, 5000)).toBe("6:00");
    expect(paceForSecondsAndMeters(0, 5000)).toBeNull();
    expect(paceForSecondsAndMeters(100, 0)).toBeNull();
    expect(paceForSecondsAndMeters(Number.NaN, 1000)).toBeNull();
  });

  it("keeps missing API fields missing instead of presenting fabricated zeros", () => {
    const view = toActivityView(stravaActivitySchema.parse({ id: 8 }));
    expect(view.distanceKm).toBeNull(); expect(view.movingTime).toBeNull(); expect(view.pace).toBeNull();
  });
});
