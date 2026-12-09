import Decimal from "decimal.js";
import type { Locale } from "@/i18n/shared";
import type { ModelEntryDraft } from "./draft-schema";
import { quickEntryMessage, selectedJournalDateWarning } from "./user-messages";

const foodPer100g: Record<string, [string, string, string, string]> = {
  rice: ["130", "2.7", "28", "0.3"], ryz: ["130", "2.7", "28", "0.3"],
  reis: ["130", "2.7", "28", "0.3"],
  chicken: ["165", "31", "0", "3.6"], kurczak: ["165", "31", "0", "3.6"],
  huhn: ["165", "31", "0", "3.6"], hahnchen: ["165", "31", "0", "3.6"],
  banana: ["89", "1.1", "22.8", "0.3"], banan: ["89", "1.1", "22.8", "0.3"],
  banane: ["89", "1.1", "22.8", "0.3"],
  apple: ["52", "0.3", "13.8", "0.2"], jabl: ["52", "0.3", "13.8", "0.2"],
  oats: ["389", "16.9", "66.3", "6.9"], owies: ["389", "16.9", "66.3", "6.9"],
};

const normalize = (value: string) => value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ł/g, "l");
const decimal = (value: string) => value.replace(",", ".");

function mockFood(name: string, quantity: string | null, unit: string | null) {
  const key = Object.keys(foodPer100g).find((food) => normalize(name).includes(food));
  const known = key && quantity && unit === "g";
  const values = known ? foodPer100g[key].map((value) => new Decimal(value).times(quantity).div(100).toDecimalPlaces(2).toString()) : null;
  return {
    name, quantity, unit,
    calories: values?.[0] ?? null, proteinG: values?.[1] ?? null, carbsG: values?.[2] ?? null, fatG: values?.[3] ?? null,
    isEstimate: Boolean(values), assumption: values ? quickEntryMessage.estimateAssumption : null,
  };
}

export function mockAnalyze(text: string, selectedDate: string, locale: Locale = "en"): ModelEntryDraft {
  // The mock stores stable message codes, so rendered copy follows the locale without changing parsing.
  void locale;
  const draft: ModelEntryDraft = { meals: [], activities: [], assumptions: [], warnings: [], clarificationNeeds: [], mentionedDate: null };
  const mentionedDate = /\b\d{4}-\d{2}-\d{2}\b/.exec(text)?.[0] ?? null;
  draft.mentionedDate = mentionedDate;
  if (mentionedDate && mentionedDate !== selectedDate) draft.warnings.push(selectedJournalDateWarning([mentionedDate], selectedDate));
  const parts = text.split(/[;\n]+|(?<=[.!?])\s+|\s+(?:then|potem|następnie|danach)\s+|\s+(?:and|i|und)\s+(?=(?:ran|run|played tennis|pobieg\w*|bieg\w*|tennis|tenis\w*|gym|fitnessstudio|krafttraining|siłown\w*|bodyweight|pompki|breakfast|lunch|dinner|snack|frühstück|mittagessen|abendessen|gegessen|gelaufen|śniadanie|obiad|kolacja))/i).map((part) => part.trim()).filter(Boolean);
  for (const part of parts) {
    const simple = normalize(part);
    let type: ModelEntryDraft["activities"][number]["type"] | null = null;
    if (/\b(run|running|ran|jog|bieg|biegl|pobiegl|lauf|laufen|gelaufen)\w*/.test(simple)) type = "RUN";
    else if (/\b(tennis|tenis)\w*/.test(simple)) type = "TENNIS";
    else if (/\b(gym|silown|lifting|fitnessstudio|krafttraining)\w*/.test(simple)) type = "GYM";
    else if (/\b(bodyweight|calisthenics|kalistenik|pompki|pushups|push-ups|przysiady|liegestutz|kniebeuge)\w*/.test(simple)) type = "BODYWEIGHT";
    if (type) {
      const distance = /\b(\d+(?:[.,]\d+)?)\s*(?:km|kilometr\w*)\b/i.exec(part)?.[1] ?? null;
      const duration = /\b(\d+)\s*(?:min\w*|minutes?|minuten)\b/i.exec(part)?.[1] ?? null;
      const energy = /\b(\d+(?:[.,]\d+)?)\s*(?:kcal|calories|kalor\w*)\b/i.exec(part)?.[1] ?? null;
      const time = /\b(?:at|o)\s+([01]\d|2[0-3]):([0-5]\d)\b/i.exec(part);
      draft.activities.push({ type, time: time ? `${time[1]}:${time[2]}` : null,
        durationMinutes: duration ? Number(duration) : null, distanceKm: type === "RUN" && distance ? decimal(distance) : null,
        caloriesBurned: energy ? decimal(energy) : null, notes: part.slice(0, 1000), energyIsEstimate: Boolean(energy),
        assumption: null });
      continue;
    }
    if (!/\b(ate|eat|eaten|had|breakfast|lunch|dinner|snack|zjad\w*|jadl\w*|sniadan\w*|obiad\w*|kolacj\w*|przekask\w*|gegessen|fruhstuck\w*|mittagessen\w*|abendessen\w*|mahlzeit\w*)/.test(simple)) continue;
    const category = /\b(breakfast|sniadan\w*|fruhstuck\w*)/.test(simple) ? (locale === "de" ? "Frühstück" : "Breakfast") : /\b(lunch|obiad\w*|mittagessen\w*)/.test(simple) ? (locale === "de" ? "Mittagessen" : "Lunch") : /\b(dinner|kolacj\w*|abendessen\w*)/.test(simple) ? (locale === "de" ? "Abendessen" : "Dinner") : /\b(snack|przekask\w*)/.test(simple) ? "Snack" : (locale === "de" ? "Mahlzeit" : "Meal");
    const time = /\b(?:at|o)\s+([01]\d|2[0-3]):([0-5]\d)\b/i.exec(part);
    const items = [...part.matchAll(/(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l|slices?|pieces?|szt|porcj\w*)\s+([\p{L}][\p{L}\s-]*?)(?=\s+(?:i|and|oraz)\s+\d|[,.;]|$)/giu)]
      .map((match) => {
        const unit = /slices?/i.test(match[2]) ? "slice" : /pieces?/i.test(match[2]) ? "piece" : /porcj/i.test(match[2]) ? "porcja" : match[2].toLowerCase();
        const name = match[3].replace(/\s+(?:at|o)\s+\d{1,2}:\d{2}.*$/i, "").trim();
        return mockFood(name, decimal(match[1]), unit);
      });
    if (!items.length) {
      const name = part.replace(/^(?:I\s+)?(?:ate|had|zjad\w*)\s+/i, "").slice(0, 120).trim() || "Food item";
      items.push(mockFood(name, null, null));
    }
    for (const item of items) {
      if (item.assumption) draft.assumptions.push(`${item.name}: ${item.assumption}`);
      else draft.clarificationNeeds.push(quickEntryMessage.reviewValues);
    }
    draft.meals.push({ name: category, time: time ? `${time[1]}:${time[2]}` : null, notes: null, items });
  }
  if (!draft.meals.length && !draft.activities.length) {
    draft.warnings.push(quickEntryMessage.noEntries);
    draft.clarificationNeeds.push(quickEntryMessage.provideDetails);
  }
  return draft;
}
