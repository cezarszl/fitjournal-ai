import { describe, expect, it } from "vitest";
import { mapStravaActivity, mapStravaType } from "./import-mapping";
import { stravaActivityDetailSchema } from "./schema";

describe("Strava import mapping", () => {
  it.each([["Run", "RUN"], ["TrailRun", "RUN"], ["VirtualRun", "RUN"], ["Tennis", "TENNIS"], ["WeightTraining", "GYM"]] as const)("maps only known sport %s to %s", (sport, expected) => {
    expect(mapStravaType({ type: sport, sport_type: sport })).toBe(expected);
  });
  it.each(["Ride", "Swim", "Workout", "Hike", "Yoga"])("leaves unsupported sport %s unmapped", (sport) => {
    expect(mapStravaType({ type: sport, sport_type: sport })).toBeNull();
  });

  it("preserves moving seconds, elapsed seconds, Berlin date, and decimal distance", () => {
    const activity = stravaActivityDetailSchema.parse({ id: 99001, athlete: { id: 123 }, name: "Early run", type: "Run", sport_type: "Run", start_date: "2026-03-28T23:30:00Z", updated_at: "2026-03-29T01:00:00Z", moving_time: 1799, elapsed_time: 1935, distance: 5234.56, total_elevation_gain: 54.25 });
    const result = mapStravaActivity(activity, "Europe/Berlin");
    expect(result.supported).toBe(true);
    if (result.supported) expect(result.value).toMatchObject({ date: "2026-03-29", durationSeconds: 1799, elapsedDurationSeconds: 1935, durationMinutes: 30, distanceKm: "5.235", elevationGainM: "54.25", externalActivityId: "99001" });
  });

  it("returns unsupported rather than guessing for generic workouts and missing dates", () => {
    const generic = stravaActivityDetailSchema.parse({ id: 10, athlete: { id: 123 }, type: "Workout", sport_type: "Workout", start_date: "2026-01-01T12:00:00Z" });
    expect(mapStravaActivity(generic).supported).toBe(false);
  });
});
