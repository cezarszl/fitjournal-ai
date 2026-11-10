import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { copyFor, formatDate, formatNumber } from "./shared";
import { en, pl } from "./messages";
import { parseLocale } from "./request";

describe("application localization", () => {
  it("keeps the Polish and English catalogs on the same key set", () => {
    expect(Object.keys(pl).sort()).toEqual(Object.keys(en).sort());
  });

  it("defaults unsupported or missing locale values to Polish", () => {
    expect(parseLocale()).toBe("pl");
    expect(parseLocale("de")).toBe("pl");
    expect(parseLocale("en")).toBe("en");
  });

  it("uses translated navigation and Polish date and number conventions", () => {
    expect(copyFor("pl", "Daily journal")).toBe("Dziennik");
    expect(copyFor("en", "Daily journal")).toBe("Daily journal");
    expect(formatDate("2026-03-01", "pl")).toContain("marca");
    expect(formatDate("2026-03-01", "en")).toContain("March");
    expect(formatNumber("1234.5", "pl")).toBe("1234,5");
    expect(formatNumber("1234.5", "en")).toBe("1,234.5");
  });

  it.each(["pl", "en"] as const)("renders translated server markup for %s", (locale) => {
    const markup = renderToStaticMarkup(createElement("h1", null, copyFor(locale, "Daily journal")));
    expect(markup).toBe(`<h1>${locale === "pl" ? "Dziennik" : "Daily journal"}</h1>`);
  });
});
