import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  headers: vi.fn(async () => new Headers({ cookie: "opaque-session-cookie" })),
  assertConfig: vi.fn(),
}));

vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: mocks.getSession } }, assertAuthConfiguration: mocks.assertConfig }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findFirst: mocks.findFirst, findUnique: mocks.findUnique } } }));

import { getAuthenticatedOwner, resolveAuthenticatedOwner } from "./auth-owner";

describe("authenticated owner resolution", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("FITJOURNAL_DEV_AUTH_BYPASS", "false");
    mocks.headers.mockResolvedValue(new Headers({ cookie: "opaque-session-cookie" }));
  });

  it("maps the validated session identity to the domain User without accepting a client id", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "auth-owner-id" }, session: { id: "auth-session-id" } });
    mocks.findFirst.mockResolvedValue({ id: "journal-owner-id", timeZone: "Europe/Berlin" });
    await expect(getAuthenticatedOwner()).resolves.toEqual({ id: "journal-owner-id", timeZone: "Europe/Berlin" });
    expect(mocks.findFirst).toHaveBeenCalledWith({ where: { authIdentity: { id: "auth-owner-id" } }, select: { id: true, timeZone: true } });
  });

  it("fails closed for an unauthenticated production request", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("FITJOURNAL_DEV_AUTH_BYPASS", "true");
    mocks.getSession.mockResolvedValue(null);
    await expect(getAuthenticatedOwner()).resolves.toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.assertConfig).toHaveBeenCalledOnce();
  });

  it("re-checks the resolved owner using the service database client", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: "auth-owner-id" }, session: { id: "auth-session-id" } });
    mocks.findFirst.mockResolvedValue({ id: "journal-owner-id", timeZone: "Europe/Berlin" });
    const serviceDb = { user: { findUnique: vi.fn().mockResolvedValue({ id: "journal-owner-id", timeZone: "Europe/Berlin" }) } };
    await expect(resolveAuthenticatedOwner(serviceDb as never)).resolves.toEqual({ id: "journal-owner-id", timeZone: "Europe/Berlin" });
    expect(serviceDb.user.findUnique).toHaveBeenCalledWith({ where: { id: "journal-owner-id" }, select: { id: true, timeZone: true } });
  });
});
