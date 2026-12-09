import type { CoachFeedback } from "./schema";

export function mockCoachFeedback(input: unknown, language: "en" | "pl" | "de"): CoachFeedback {
  const data = input as { foodCoverage?: { daysWithMeals: number; totalDays: number }; foodRecorded?: boolean; goals?: Record<string, string | null> | null };
  if (language === "pl") return {
    summary: "To podsumowanie demonstracyjne powstało wyłącznie na podstawie zapisanych danych.",
    positiveObservations: data.foodRecorded || (data.foodCoverage?.daysWithMeals ?? 0) > 0 ? ["W dzienniku są zapisane dane do przeglądu."] : [],
    possibleGaps: [], suggestions: ["Uzupełnij dziennik, jeśli chcesz uzyskać pełniejszy obraz."],
    dataLimitations: ["Tryb mock nie generuje spersonalizowanej analizy AI."],
  };
  if (language === "de") return {
    summary: "Diese Beispielauswertung basiert ausschließlich auf gespeicherten Einträgen.",
    positiveObservations: data.foodRecorded || (data.foodCoverage?.daysWithMeals ?? 0) > 0 ? ["Es sind Tagebucheinträge zur Prüfung vorhanden."] : [],
    possibleGaps: [], suggestions: ["Ergänze dein Tagebuch, wenn du ein vollständigeres Bild erhalten möchtest."],
    dataLimitations: ["Der Mock-Modus erstellt keine personalisierte KI-Auswertung."],
  };
  return {
    summary: "This demonstration feedback uses only persisted records.",
    positiveObservations: data.foodRecorded || (data.foodCoverage?.daysWithMeals ?? 0) > 0 ? ["There are recorded journal entries to review."] : [],
    possibleGaps: [], suggestions: ["Add journal records if you want a more complete picture."],
    dataLimitations: ["Mock mode does not generate personalized AI analysis."],
  };
}
