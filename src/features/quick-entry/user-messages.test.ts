import { describe, expect, it } from "vitest";
import { localizeQuickEntryMessage, quickEntryMessage, selectedJournalDateWarning } from "./user-messages";

describe("Quick Entry application messages", () => {
  it("localizes stable no-entry markers in both languages", () => {
    expect(localizeQuickEntryMessage("pl", quickEntryMessage.noEntries)).toBe("W podanym opisie nie wykryto ukończonego posiłku ani aktywności fizycznej.");
    expect(localizeQuickEntryMessage("en", quickEntryMessage.noEntries)).toBe("No completed meals or physical activities were detected in the provided journal text.");
    expect(localizeQuickEntryMessage("pl", quickEntryMessage.provideDetails)).toContain("Podaj posiłek");
  });

  it("translates known legacy English messages while preserving unknown model-authored explanations", () => {
    expect(localizeQuickEntryMessage("pl", "No completed meals or physical activities were detected in the provided journal text.")).toContain("nie wykryto");
    expect(localizeQuickEntryMessage("pl", "Please provide meal or activity entries (foods with amounts or completed activities with duration/distance) to parse.")).toContain("Podaj posiłek");
    const modelNote = "Zakładam, że ryż podano po ugotowaniu.";
    expect(localizeQuickEntryMessage("pl", modelNote)).toBe(modelNote);
  });

  it("localizes deterministic date warnings and validation errors", () => {
    const warning = selectedJournalDateWarning(["2026-07-09"], "2026-07-08");
    expect(localizeQuickEntryMessage("pl", warning)).toContain("W tekście pojawia się data 2026-07-09");
    expect(localizeQuickEntryMessage("pl", "Enter a value before approval")).toContain("uzupełnij wyróżnione pola");
    expect(localizeQuickEntryMessage("en", "Choose a supported unit")).toBe("Choose a supported unit before saving.");
  });

  it("localizes legacy provider failures without exposing provider details", () => {
    expect(localizeQuickEntryMessage("pl", "OpenAI API credits or billing are unavailable. Check the API project's billing and usage limits.")).toContain("Brak dostępnych środków");
    expect(localizeQuickEntryMessage("pl", "The AI ran out of response tokens before completing the draft. Try one meal or activity at a time.")).toContain("Odpowiedź AI została ucięta");
  });
});
