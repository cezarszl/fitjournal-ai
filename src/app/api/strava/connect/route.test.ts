import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth-owner", () => ({ getAuthenticatedOwner: vi.fn(async () => null) }));

import { POST } from "./route";

describe("Strava connect endpoint authorization", () => {
  it("rejects an anonymous direct API request", async () => {
    const request = new NextRequest("http://localhost:3000/api/strava/connect", { method: "POST", headers: { origin: "http://localhost:3000", host: "localhost:3000" } });
    const response = await POST(request);
    expect(response.status).toBe(401);
  });
});
