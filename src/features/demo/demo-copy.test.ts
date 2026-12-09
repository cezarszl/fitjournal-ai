import { describe, expect, it } from "vitest";
import { demoCopy, demoDetail, demoTranslationCoverage } from "./demo-copy";

describe("demo localization", () => {
  it("keeps German, Polish, and English demo catalogs structurally complete", () => {
    const catalogs = demoTranslationCoverage();
    expect(catalogs.de.sort()).toEqual(catalogs.en.sort());
    expect(catalogs.pl.sort()).toEqual(catalogs.en.sort());
    for (const locale of ["de", "pl", "en"] as const) for (const key of catalogs.en) expect(demoCopy(locale, key)).toBeTruthy();
    expect(demoCopy("de", "Demo mode")).toBe("Demo-Modus");
    expect(demoCopy("de", "Return to sign in")).toBe("Zur Anmeldung");
  });

  it("localizes example prompts, mock drafts, and activity empty states", () => {
    expect(demoDetail("de", "aiPlaceholder")).toContain("Zum Beispiel");
    expect(demoDetail("pl", "aiDraft")).toContain("białko");
    expect(demoDetail("en", "activityEmpty")).toContain("activities");
  });
});
