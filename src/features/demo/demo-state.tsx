"use client";

import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";
import type { DemoActivity, DemoFood, DemoGoals, DemoMeal, DemoWeight } from "./demo-data";
import { createDemoFixtures } from "./demo-data";
import type { Locale } from "@/i18n/shared";

type DemoState = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  meals: DemoMeal[];
  activities: DemoActivity[];
  weights: DemoWeight[];
  goals: DemoGoals;
  addMeal: (date: string, name: string, food: DemoFood) => void;
  updateMeal: (id: string, name: string, food: DemoFood) => void;
  deleteMeal: (id: string) => void;
  updateGoals: (goals: DemoGoals) => void;
  reset: () => void;
};
const Context = createContext<DemoState | null>(null);

export function DemoStateProvider({ children, initialLocale = "de" }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [fixtures, setFixtures] = useState(createDemoFixtures);
  const addMeal = (date: string, name: string, food: DemoFood) => setFixtures((current) => ({ ...current, meals: [...current.meals, { id: `visitor-${crypto.randomUUID()}`, date, name, time: "12:00", items: [{ ...food }] }] }));
  const updateMeal = (id: string, name: string, food: DemoFood) => setFixtures((current) => ({ ...current, meals: current.meals.map((meal) => meal.id === id ? { ...meal, name, items: [{ ...food }] } : meal) }));
  const deleteMeal = (id: string) => setFixtures((current) => ({ ...current, meals: current.meals.filter((meal) => meal.id !== id) }));
  const updateGoals = (goals: DemoGoals) => setFixtures((current) => ({ ...current, goals: { ...goals } }));
  const reset = () => setFixtures(createDemoFixtures());
  return <Context.Provider value={{ locale, setLocale, ...fixtures, addMeal, updateMeal, deleteMeal, updateGoals, reset }}>{children}</Context.Provider>;
}

export function useDemoState() {
  const value = useContext(Context);
  if (!value) throw new Error("DemoStateProvider is required");
  return value;
}
