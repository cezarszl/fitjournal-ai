import { copyText, hasCopyKey, type Locale } from "@/i18n/shared";

/** Stable markers keep application-generated copy independent from the UI locale. */
export const quickEntryMessage = {
  noEntries: "[[fitjournal.quick-entry:no-entries]]",
  provideDetails: "[[fitjournal.quick-entry:provide-details]]",
  estimateAssumption: "[[fitjournal.quick-entry:estimate-assumption]]",
  missingAmountAssumption: "[[fitjournal.quick-entry:missing-amount-assumption]]",
  missingAmount: "[[fitjournal.quick-entry:missing-amount]]",
  reviewValues: "[[fitjournal.quick-entry:review-values]]",
} as const;

export function selectedJournalDateWarning(mentionedDates: string[], selectedDate: string): string {
  return `[[fitjournal.quick-entry:selected-date:${mentionedDates.join(",")}|${selectedDate}]]`;
}

export function appliedProductAssumption(name: string, quantity: string, unit: string): string {
  return `[[fitjournal.quick-entry:applied-product|${encodeURIComponent(name)}|${encodeURIComponent(quantity)}|${encodeURIComponent(unit)}]]`;
}

const legacyMessages: Record<string, string> = {
  "No completed meals or physical activities were detected in the provided journal text.": quickEntryMessage.noEntries,
  "No completed meal or activity was recognized.": quickEntryMessage.noEntries,
  "Please provide meal or activity entries (foods with amounts or completed activities with duration/distance) to parse.": quickEntryMessage.provideDetails,
  "Mock food-table estimate per 100 g; verify against your food label": quickEntryMessage.estimateAssumption,
  "The AI response was incomplete. Please try a shorter description.": "Analysis failed. Check your connection and try again.",
  "The AI response was incomplete or invalid. Try describing fewer entries.": "Analysis failed. Check your connection and try again.",
  "The analysis was incomplete or invalid. Try describing fewer entries.": "Analysis failed. Check your connection and try again.",
  "The AI request timed out. Please try again.": "Analysis failed. Check your connection and try again.",
  "The AI service could not process this description.": "Analysis failed. Check your connection and try again.",
  "The AI service reported a failed response. Please try again later.": "Analysis failed. Check your connection and try again.",
  "The AI response did not finish. Please submit the description again.": "Analysis failed. Check your connection and try again.",
  "The AI finished without a valid structured draft. Please try again.": "Analysis failed. Check your connection and try again.",
  "Set OPENAI_API_KEY on the server before enabling OpenAI mode.": "Analysis failed. Check AI_PROVIDER configuration.",
  "The AI ran out of response tokens before completing the draft. Try one meal or activity at a time.": "The AI ran out of response tokens before completing the draft. Try one meal or activity at a time.",
  "Enter a description of 3–2000 characters and choose a valid date.": "Enter a description of 3–2000 characters and choose a valid date.",
  "The analysis could not be completed. Check AI_PROVIDER configuration.": "Analysis failed. Check AI_PROVIDER configuration.",
  "Review the draft fields before approving.": "Review and complete the highlighted draft fields before saving.",
  "Review and complete the highlighted draft fields before saving.": "Review and complete the highlighted draft fields before saving.",
  "Invalid selected date or draft.": "Review the draft fields before approving.",
  "The draft is too large. Analyze a shorter description.": "The draft is too large. Analyze a shorter description.",
  "Enter a value before approval": "Complete the highlighted draft fields before saving.",
  "Choose a supported unit": "Choose a supported unit before saving.",
  "Use HH:mm time": "Enter a valid time in 24-hour format.",
  "Use a real calendar date in YYYY-MM-DD format": "Choose a valid calendar date.",
  "Nutrition requires a known consumed quantity and unit": "Enter the consumed quantity and unit before saving nutrition.",
  "Select at least one entry": "Select at least one meal or activity before saving.",
  "The API key was rejected. Check the server configuration.": "The API key was rejected. Check the server configuration.",
  "OpenAI API credits or billing are unavailable. Check the API project's billing and usage limits.": "OpenAI API credits or billing are unavailable. Check the API project's billing and usage limits.",
  "The OpenAI API rate limit was reached. Wait briefly before trying again.": "The OpenAI API rate limit was reached. Wait briefly before trying again.",
  "The configured model is unavailable to this API project. Check its model access and configuration.": "The configured model is unavailable to this API project. Check its model access and configuration.",
  "The AI service is unavailable. Try again later.": "The AI service is unavailable. Try again later.",
};

const knownCodes = new Set<string>(Object.values(quickEntryMessage));

/** Resolve stable app markers and known legacy English copy; leave model-authored text untouched. */
export function localizeQuickEntryMessage(locale: Locale, message: string): string {
  const candidate = legacyMessages[message] ?? message;
  if (knownCodes.has(candidate)) return copyText(locale, messageKey(candidate));
  if (candidate !== message) return copyText(locale, candidate);

  const fieldIssues = message.split(" · ").map((part) => {
    const match = /^((?:meals|activities)\.\d+(?:\.items\.\d+)?): (.+)$/.exec(part);
    return match ? `${match[1].split(".")[0]}: ${localizeQuickEntryMessage(locale, match[2])}` : part;
  });
  if (fieldIssues.some((part, index) => part !== message.split(" · ")[index])) return fieldIssues.join(" · ");

  const missingAmount = /^(.+): add the consumed quantity and unit before nutrition can be estimated\.$/.exec(message);
  if (missingAmount) return `${missingAmount[1]}: ${copyText(locale, "Enter the consumed quantity and unit before nutrition can be estimated.")}`;
  const reviewValues = /^(.+): check quantity, unit, and nutrient totals before saving\.$/.exec(message);
  if (reviewValues) return `${reviewValues[1]}: ${copyText(locale, "Check the quantity, unit, and nutrient totals before saving.")}`;
  const missingNutrition = /^Nutrition was omitted because the consumed amount or unit is unknown\.$/.exec(message);
  if (missingNutrition) return copyText(locale, "Nutrition was omitted because the consumed amount or unit is unknown.");
  const dateWarning = /^Text mentions (.+); entries remain on selected date (\d{4}-\d{2}-\d{2})\.$/.exec(message);
  if (dateWarning) return copyText(locale, "Text mentions {mentionedDate}; entries remain on selected date {date}.", { mentionedDate: dateWarning[1], date: dateWarning[2] });
  const codedDateWarning = /^\[\[fitjournal\.quick-entry:selected-date:(\d{4}-\d{2}-\d{2}(?:,\d{4}-\d{2}-\d{2})*)\|(\d{4}-\d{2}-\d{2})\]\]$/.exec(message);
  if (codedDateWarning) return copyText(locale, "Text mentions {mentionedDate}; entries remain on selected date {date}.", { mentionedDate: codedDateWarning[1].replaceAll(",", ", "), date: codedDateWarning[2] });
  const appliedProduct = /^\[\[fitjournal\.quick-entry:applied-product\|([^|]*)\|([^|]*)\|([^|]*)\]\]$/.exec(message);
  if (appliedProduct) {
    try { return copyText(locale, "Applied saved product {name}; values scaled from {quantity} {unit}.", { name: decodeURIComponent(appliedProduct[1]), quantity: decodeURIComponent(appliedProduct[2]), unit: decodeURIComponent(appliedProduct[3]) }); }
    catch { return copyText(locale, "Saved product values were applied to this consumed quantity."); }
  }
  const estimateWithFood = /^(.+): Mock food-table estimate per 100 g; verify against your food label$/.exec(message);
  if (estimateWithFood) return `${estimateWithFood[1]}: ${copyText(locale, "Estimated using general food composition values per 100 g; verify the product and preparation.")}`;
  const estimateSuffix = `: ${quickEntryMessage.estimateAssumption}`;
  if (message.endsWith(estimateSuffix)) return `${message.slice(0, -estimateSuffix.length)}: ${copyText(locale, "Estimated using general food composition values per 100 g; verify the product and preparation.")}`;
  return hasCopyKey(candidate) ? copyText(locale, candidate) : message;
}

function messageKey(marker: string): string {
  switch (marker) {
    case quickEntryMessage.noEntries: return "No completed meal or activity was recognized.";
    case quickEntryMessage.provideDetails: return "Please provide meal or activity details to analyze.";
    case quickEntryMessage.estimateAssumption: return "Estimated using general food composition values per 100 g; verify the product and preparation.";
    case quickEntryMessage.missingAmountAssumption: return "Nutrition was omitted because the consumed amount or unit is unknown.";
    case quickEntryMessage.missingAmount: return "Enter the consumed quantity and unit before nutrition can be estimated.";
    case quickEntryMessage.reviewValues: return "Check the quantity, unit, and nutrient totals before saving.";
    default: return marker;
  }
}
