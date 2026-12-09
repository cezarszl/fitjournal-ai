// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DemoApp } from "./demo-app";
import { DemoStateProvider, useDemoState } from "./demo-state";
import type { DemoFood } from "./demo-data";

const { push, refresh, setLocaleAction } = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), setLocaleAction: vi.fn().mockResolvedValue(undefined) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/demo", useRouter: () => ({ push, refresh }) }));
vi.mock("@/i18n/actions", () => ({ setLocaleAction }));

describe("public demo", () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });

  it("starts in German and clearly labels fictional, tab-local data", () => {
    render(<DemoStateProvider><DemoApp page="overview" /></DemoStateProvider>);
    expect(screen.getByText("Demo-Modus")).toBeTruthy();
    expect(screen.getByText("Fiktive Daten · nur in diesem Tab · werden beim Neuladen zurückgesetzt")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Entdecke FitJournal AI/ })).toBeTruthy();
    expect(document.documentElement.lang).toBe("de");
  });

  it("restores a visitor's saved PL/EN choice when the demo remounts", () => {
    render(<DemoStateProvider initialLocale="pl"><DemoApp page="overview" /></DemoStateProvider>);
    expect(screen.getByText("Tryb demo")).toBeTruthy();
    expect(document.documentElement.lang).toBe("pl");
  });

  it.each([["pl", "Tryb demo"], ["en", "Demo mode"]] as const)("supports %s switching without leaving the demo", async (locale, title) => {
    const user = userEvent.setup();
    render(<DemoStateProvider><DemoApp page="overview" /></DemoStateProvider>);
    await user.click(screen.getByRole("button", { name: locale.toUpperCase() }));
    expect(await screen.findByText(title)).toBeTruthy();
    expect(setLocaleAction).toHaveBeenCalledWith(locale);
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps meal edits in demo state and reset restores the deterministic fixture", async () => {
    const user = userEvent.setup();
    render(<DemoStateProvider><DemoApp page="journal" /></DemoStateProvider>);
    await user.clear(screen.getByLabelText("Mahlzeitenname"));
    await user.type(screen.getByLabelText("Mahlzeitenname"), "Demo-Snack");
    await user.click(screen.getByRole("button", { name: "In dieser Demo speichern" }));
    expect(await screen.findByText("Demo-Snack")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Demo zurücksetzen" }));
    expect(screen.queryByText("Demo-Snack")).toBeNull();
    expect(screen.getByText("Frühstück")).toBeTruthy();
  });

  it("uses no owner services and keeps independent provider instances isolated", async () => {
    function Probe({ label }: { label: string }) {
      const state = useDemoState();
      return <div><output aria-label={`${label} meals`}>{state.meals.length}</output><button type="button" onClick={() => state.addMeal("2026-11-30", "Probe", { name: "Apfel", quantity: "100", unit: "g", kcal: 52, protein: 0.3, carbs: 14, fat: 0.2 } satisfies DemoFood)}>{label}</button></div>;
    }
    const user = userEvent.setup();
    render(<><DemoStateProvider><Probe label="Visitor A" /></DemoStateProvider><DemoStateProvider><Probe label="Visitor B" /></DemoStateProvider></>);
    const before = screen.getAllByLabelText(/meals$/).map((output) => output.textContent);
    await user.click(screen.getByRole("button", { name: "Visitor A" }));
    const after = screen.getAllByLabelText(/meals$/).map((output) => output.textContent);
    expect(Number(after[0])).toBe(Number(before[0]) + 1);
    expect(after[1]).toBe(before[1]);
    expect(screen.getAllByLabelText(/meals$/).every((node) => within(node.parentElement!).queryByRole("alert") === null)).toBe(true);
  });

  it("shows deterministic AI and fictional Strava examples without real provider actions", async () => {
    const user = userEvent.setup();
    render(<DemoStateProvider><DemoApp page="ai" /></DemoStateProvider>);
    await user.type(screen.getByLabelText("KI-Schnelleingabe"), "150 g Skyr und eine Banane");
    await user.click(screen.getByRole("button", { name: "Beispieltext analysieren" }));
    expect(await screen.findByText("Beispieldraft")).toBeTruthy();
    expect(screen.getByText(/keine KI-Anfrage gesendet/i)).toBeTruthy();
    expect(screen.getByText("Fiktives Strava-Beispiel")).toBeTruthy();
  });
});
