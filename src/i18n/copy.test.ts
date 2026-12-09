import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { copyFor, formatDate, formatNumber } from "./shared";
import { de, en, pl } from "./messages";
import { parseLocale } from "./request";

describe("application localization", () => {
  it("keeps all locale catalogs on the same key set", () => {
    expect(Object.keys(pl).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(de).sort()).toEqual(Object.keys(en).sort());
  });

  it("covers the German UI catalog without English fallback strings", () => {
    const unchanged = new Set(["FitJournal AI", "Strava", "Tennis", "TENNIS", "Yoga", "Pickleball", "Name", "kcal", "km", "kg", "ml", "g", "min/km"]);
    const untranslated = Object.keys(en).filter((key) => de[key as keyof typeof de] === en[key as keyof typeof en] && !unchanged.has(key));
    expect(untranslated).toEqual([]);
    expect(copyFor("de", "No completed meal or activity was recognized.")).toContain("Mahlzeiten");
    expect(copyFor("de", "Enter a product name.")).toBe("Bitte gib einen Produktnamen ein.");
  });

  it("defaults unsupported or missing locale values to Polish", () => {
    expect(parseLocale()).toBe("pl");
    expect(parseLocale("de")).toBe("de");
    expect(parseLocale("en")).toBe("en");
  });

  it("uses translated navigation and Polish date and number conventions", () => {
    expect(copyFor("pl", "Daily journal")).toBe("Dziennik");
    expect(copyFor("en", "Daily journal")).toBe("Daily journal");
    expect(formatDate("2026-03-01", "pl")).toContain("marca");
    expect(formatDate("2026-03-01", "en")).toContain("March");
    expect(formatNumber("1234.5", "pl")).toBe("1234,5");
    expect(formatNumber("1234.5", "en")).toBe("1,234.5");
    expect(formatDate("2026-03-01", "de")).toContain("März");
    expect(formatNumber("1234.5", "de")).toBe("1.234,5");
    expect(copyFor("de", "Daily journal")).toBe("Tagebuch");
  });

  it.each(["pl", "en", "de"] as const)("renders translated server markup for %s", (locale) => {
    const markup = renderToStaticMarkup(createElement("h1", null, copyFor(locale, "Daily journal")));
    expect(markup).toBe(`<h1>${locale === "pl" ? "Dziennik" : locale === "de" ? "Tagebuch" : "Daily journal"}</h1>`);
  });
});
