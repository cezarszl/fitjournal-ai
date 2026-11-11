// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { LocaleProvider } from "@/i18n/locale-provider";
import { StravaSyncStatus } from "./sync-status";

vi.mock("./sync-actions", () => ({ getStravaSyncStatusAction: vi.fn(), retryStravaSyncAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
const localeState = vi.hoisted(() => ({ value: "en" as "en" | "pl" }));
vi.mock("next-intl", () => ({ useLocale: () => localeState.value }));

const summary = {
  id: "job-1", status: "COMPLETED" as const, importedCount: 2, alreadyImportedCount: 1,
  tombstonedCount: 0, beforeStartCount: 0, unsupportedCount: 1, possibleDuplicateCount: 1,
  possibleDuplicateIds: ["98765"], failedCount: 0, lastErrorCode: null, retryAt: null, queuePublishedAt: "2026-11-13T09:00:00Z",
};

describe("Strava automatic sync status", () => {
  afterEach(() => cleanup());

  it.each(["en", "pl"] as const)("localizes result and provides duplicate review in %s", (locale) => {
    localeState.value = locale;
    render(<LocaleProvider locale={locale}><StravaSyncStatus initial={summary} /></LocaleProvider>);
    expect(screen.getByText(locale === "pl" ? "Synchronizacja Strava zakończona" : "Strava sync completed")).toBeTruthy();
    expect(screen.getByText("98765")).toBeTruthy();
    expect(screen.getByRole("link", { name: locale === "pl" ? "Sprawdź możliwe duplikaty w Stravie" : "Review possible duplicates on Strava" })).toBeTruthy();
  });
});
