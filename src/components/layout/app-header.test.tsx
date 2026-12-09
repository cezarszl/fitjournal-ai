// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { LocaleProvider } from "@/i18n/locale-provider";

const { refresh, setLocaleAction, setThemeAction } = vi.hoisted(() => ({ refresh: vi.fn(), setLocaleAction: vi.fn(), setThemeAction: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/statistics", useRouter: () => ({ refresh }) }));
vi.mock("@/i18n/actions", () => ({ setLocaleAction }));
vi.mock("@/i18n/theme-actions", () => ({ setThemeAction }));

import { AppHeader } from "./app-header";

function renderHeader(locale: "pl" | "en" | "de" = "pl") {
  return render(<NextIntlClientProvider locale={locale} messages={{}}><LocaleProvider locale={locale}><AppHeader journalHref="/journal/2026-11-10" initialTheme="light" /></LocaleProvider></NextIntlClientProvider>);
}

describe("shared app header", () => {
  beforeEach(() => { vi.clearAllMocks(); document.documentElement.className = ""; });
  afterEach(() => { cleanup(); document.documentElement.className = ""; });

  it("shows the active route and toggles a persisted theme without changing locale", async () => {
    const user = userEvent.setup();
    renderHeader();
    expect(screen.getByRole("link", { name: "Statystyki" }).getAttribute("aria-current")).toBe("page");
    await user.click(screen.getByRole("button", { name: "Włącz ciemny motyw" }));
    await waitFor(() => expect(setThemeAction).toHaveBeenCalledWith("dark"));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(setLocaleAction).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Włącz jasny motyw" })).toBeTruthy();
  });

  it("opens a keyboard-accessible mobile menu and closes it after navigation", async () => {
    const user = userEvent.setup();
    renderHeader();
    const menuButton = screen.getByRole("button", { name: "Otwórz nawigację" });
    menuButton.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: "Zamknij nawigację" }).getAttribute("aria-expanded")).toBe("true");
    const navigations = screen.getAllByRole("navigation", { name: "Nawigacja główna" });
    await user.click(within(navigations.at(-1)!).getByRole("link", { name: "Cele" }));
    expect(screen.getByRole("button", { name: "Otwórz nawigację" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("persists a language selection independently of theme", async () => {
    const user = userEvent.setup();
    renderHeader();
    await user.click(screen.getByRole("button", { name: /Angielski/ }));
    await waitFor(() => expect(setLocaleAction).toHaveBeenCalledWith("en"));
    expect(setThemeAction).not.toHaveBeenCalled();
  });

  it("offers German as an accessible persisted locale", async () => {
    const user = userEvent.setup();
    renderHeader("de");
    expect(screen.getByRole("link", { name: "Statistiken" })).toBeTruthy();
    const german = screen.getByRole("button", { name: /Deutsch/ });
    expect(german.getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: /Polnisch/ }));
    await waitFor(() => expect(setLocaleAction).toHaveBeenCalledWith("pl"));
  });
});
