import { describe, expect, it } from "vitest";
import { runningPace } from "./pace";

describe("running pace", () => {
  it("uses decimal distance and rounds to the nearest second", () => {
    expect(runningPace(10, "1.6")).toBe("6:15");
    expect(runningPace(10, "1.7")).toBe("5:53");
    expect(runningPace(1, "0.016")).toBe("62:30");
  });
  it.each([
    [null, "5"], [10, null], [0, "5"], [-1, "5"], [10, "0"], [10, "-2"], [10, "bad"], [1.5, "5"], [1441, "5"],
  ])("returns null for duration %s and distance %s", (minutes, distance) => {
    expect(runningPace(minutes, distance)).toBeNull();
  });
});
