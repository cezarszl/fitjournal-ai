export const DEMO_REFERENCE_END = "2026-11-30";

export type DemoFood = { name: string; quantity: string; unit: string; kcal: number; protein: number; carbs: number; fat: number };
export type DemoMeal = { id: string; date: string; name: string; time: string; items: DemoFood[] };
export type DemoActivity = { id: string; date: string; name: string; kind: "Laufen" | "Tennis" | "Krafttraining"; distanceKm: number | null; durationMin: number; source: "Manuell" | "Strava-Demo" };
export type DemoWeight = { date: string; kg: number };
export type DemoGoals = { kcal: number; protein: number; carbs: number; fat: number; weight: number; weeklyRun: number };

const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const menus: Array<{ name: string; time: string; foods: DemoFood[] }> = [
  { name: "Frühstück", time: "07:45", foods: [{ name: "Haferflocken", quantity: "70", unit: "g", kcal: 265, protein: 9.1, carbs: 46.5, fat: 4.9 }, { name: "Skyr natur", quantity: "150", unit: "g", kcal: 96, protein: 16.5, carbs: 6, fat: 0.6 }, { name: "Heidelbeeren", quantity: "80", unit: "g", kcal: 46, protein: 0.6, carbs: 11.6, fat: 0.2 }] },
  { name: "Mittagessen", time: "12:40", foods: [{ name: "Hähnchenbrust, gegart", quantity: "140", unit: "g", kcal: 231, protein: 43.4, carbs: 0, fat: 5 }, { name: "Basmatireis, gegart", quantity: "180", unit: "g", kcal: 234, protein: 4.9, carbs: 50.8, fat: 0.7 }, { name: "Brokkoli, gedämpft", quantity: "120", unit: "g", kcal: 42, protein: 3.4, carbs: 8.6, fat: 0.5 }] },
  { name: "Abendessen", time: "19:10", foods: [{ name: "Vollkornbrot", quantity: "100", unit: "g", kcal: 235, protein: 8.5, carbs: 43, fat: 3.3 }, { name: "Avocado", quantity: "50", unit: "g", kcal: 80, protein: 1, carbs: 4.3, fat: 7.4 }, { name: "Hüttenkäse", quantity: "100", unit: "g", kcal: 98, protein: 12.5, carbs: 3.4, fat: 4.3 }] },
];

export function createDemoFixtures() {
  const meals: DemoMeal[] = [];
  for (let day = 0; day < 30; day++) {
    if (day % 7 === 5) continue; // a few honest logging gaps
    const date = addDays(DEMO_REFERENCE_END, day - 29);
    for (let mealIndex = 0; mealIndex < menus.length; mealIndex++) {
      const menu = menus[mealIndex];
      meals.push({ id: `m-${date}-${mealIndex}`, date, name: menu.name, time: menu.time, items: menu.foods.map((food) => ({ ...food })) });
    }
  }
  const activities: DemoActivity[] = [];
  for (let day = 1; day < 30; day += 4) {
    const date = addDays(DEMO_REFERENCE_END, day - 29);
    activities.push({ id: `run-${date}`, date, name: day % 2 ? "Locker am Kanal" : "Abendlauf im Park", kind: "Laufen", distanceKm: 5 + (day % 4) * 1.25, durationMin: 29 + day % 9, source: day % 3 ? "Manuell" : "Strava-Demo" });
  }
  for (const day of [3, 12, 21, 28]) activities.push({ id: `tennis-${day}`, date: addDays(DEMO_REFERENCE_END, day - 29), name: "Doppel mit Freunden", kind: "Tennis", distanceKm: null, durationMin: 75, source: "Manuell" });
  for (const day of [1, 8, 15, 22, 29]) activities.push({ id: `strength-${day}`, date: addDays(DEMO_REFERENCE_END, day - 29), name: "Ganzkörpertraining", kind: "Krafttraining", distanceKm: null, durationMin: 48, source: "Manuell" });
  const weights: DemoWeight[] = Array.from({ length: 15 }, (_, index) => ({ date: addDays(DEMO_REFERENCE_END, -28 + index * 2), kg: Number((75.2 - index * 0.11 + [0, 0.06, -0.04, 0.03, -0.02][index % 5]).toFixed(2)) }));
  const goals: DemoGoals = { kcal: 2250, protein: 135, carbs: 275, fat: 75, weight: 72.5, weeklyRun: 18 };
  const foods = [
    { name: "Haferflocken", brand: "Beispielmühle", kcal: 379, protein: 13.5, carbs: 67, fat: 7 },
    { name: "Skyr natur", brand: "Nordhof", kcal: 64, protein: 11, carbs: 4, fat: 0.4 },
    { name: "Basmatireis, trocken", brand: "Kornhaus", kcal: 350, protein: 8, carbs: 78, fat: 1 },
    { name: "Hähnchenbrust", brand: "Beispielmarkt", kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
    { name: "Vollkornbrot", brand: "Backstube", kcal: 235, protein: 8.5, carbs: 43, fat: 3.3 },
    { name: "Olivenöl", brand: null, kcal: 884, protein: 0, carbs: 0, fat: 100 },
  ];
  const templates = [
    { name: "Porridge mit Beeren", items: ["Haferflocken · 70 g", "Skyr natur · 150 g", "Heidelbeeren · 80 g"], kcal: 407 },
    { name: "Reis-Bowl mit Hähnchen", items: ["Hähnchenbrust, gegart · 140 g", "Basmatireis, gegart · 180 g", "Brokkoli · 120 g"], kcal: 507 },
    { name: "Brotzeit mit Avocado", items: ["Vollkornbrot · 100 g", "Avocado · 50 g", "Hüttenkäse · 100 g"], kcal: 413 },
  ];
  return { meals, activities, weights, goals, foods, templates };
}

export function demoMealTotals(items: DemoFood[]) {
  return items.reduce((sum, item) => ({ kcal: sum.kcal + item.kcal, protein: Number((sum.protein + item.protein).toFixed(1)), carbs: Number((sum.carbs + item.carbs).toFixed(1)), fat: Number((sum.fat + item.fat).toFixed(1)) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

export function formatDemoDate(date: string, locale: "de" | "pl" | "en") {
  return new Intl.DateTimeFormat(locale === "de" ? "de-DE" : locale === "pl" ? "pl-PL" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
}
