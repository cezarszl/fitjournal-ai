import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayInTimeZone } from "@/lib/dates/calendar-date";

const redirect = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/features/journal/local-time-zone", () => ({ localTimeZone: async () => "Europe/Berlin" }));
import HomePage from "./(app)/page";

describe("homepage", () => {
  beforeEach(() => redirect.mockReset());
  it("redirects to the current date in the configured timezone", async () => {
    await HomePage();
    expect(redirect).toHaveBeenCalledWith(`/journal/${todayInTimeZone("Europe/Berlin")}`);
  });
});
