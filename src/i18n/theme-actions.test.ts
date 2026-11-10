import { beforeEach, describe, expect, it, vi } from "vitest";

const { setCookie } = vi.hoisted(() => ({ setCookie: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: setCookie }) }));

import { setThemeAction } from "./theme-actions";

describe("theme preference persistence", () => {
  beforeEach(() => setCookie.mockClear());

  it("persists a valid theme in a protected long-lived cookie", async () => {
    await setThemeAction("dark");
    expect(setCookie).toHaveBeenCalledWith("FITJOURNAL_THEME", "dark", expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 31_536_000 }));
  });

  it("ignores unsupported theme values", async () => {
    await setThemeAction("system");
    expect(setCookie).not.toHaveBeenCalled();
  });
});
