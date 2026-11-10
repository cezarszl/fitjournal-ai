import { describe, expect, it } from "vitest";
import { parseTheme } from "./theme";

describe("theme preference", () => {
  it("defaults to light and accepts only the persisted dark value", () => {
    expect(parseTheme()).toBe("light");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("invalid")).toBe("light");
  });
});
