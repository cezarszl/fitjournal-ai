import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getOwner: vi.fn(), redirect: vi.fn((url: string) => { throw new Error(`REDIRECT:${url}`); }) }));
vi.mock("@/lib/auth-owner", () => ({ getAuthenticatedOwner: mocks.getOwner }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { stravaSyncJob: { findFirst: vi.fn().mockResolvedValue(null) } } }));

import AuthenticatedLayout from "./layout";

describe("authenticated app layout", () => {
  it("redirects an anonymous page request to the sign-in screen", async () => {
    mocks.getOwner.mockResolvedValueOnce(null);
    await expect(AuthenticatedLayout({ children: null })).rejects.toThrow("REDIRECT:/login");
  });
});
