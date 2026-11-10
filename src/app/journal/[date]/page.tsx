import { notFound } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { DateNavigation } from "@/features/journal/date-navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { journal } from "@/features/journal/server";
import { MealList } from "@/features/meals/meal-list";
import { ActivityList } from "@/features/activities/activity-list";
import { WeightSection } from "@/features/weight/weight-section";
import { QuickEntry } from "@/features/quick-entry/quick-entry";
import { SectionNavigation } from "@/features/journal/section-navigation";
import {
  calendarDateSchema,
  formatCalendarDate,
} from "@/lib/dates/calendar-date";

export const dynamic = "force-dynamic";

export default async function JournalPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  if (!calendarDateSchema.safeParse(date).success) notFound();
  const [result, historyResult, timeZone] = await Promise.all([
    journal.getDailyJournal({ date }),
    journal.getWeightHistory(),
    localTimeZone(),
  ]);
  if (!result.ok)
    return (
      <main className="mx-auto max-w-5xl p-6">
        <h1 className="text-2xl font-semibold">FitJournal AI</h1>
        <p
          role="alert"
          className="mt-6 rounded-md border border-destructive p-4"
        >
          {result.error.message}
        </p>
      </main>
    );
  const { meals, activities, weight, totals } = result.value;
  const nutrients = [
    { label: "Calories", value: totals.calories, unit: "kcal" },
    { label: "Protein", value: totals.proteinG, unit: "g" },
    { label: "Carbs", value: totals.carbsG, unit: "g" },
    { label: "Fat", value: totals.fatG, unit: "g" },
  ];
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-5">
        <div>
          <p className="text-sm font-medium tracking-wide text-primary">
            FITJOURNAL AI
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Daily journal
          </h1>
          <p className="mt-1 text-muted-foreground">
            {formatCalendarDate(date)} · {timeZone}
          </p>
        </div>
        <SectionNavigation journalDate={date} />
        <DateNavigation date={date} />
      </header>
      <section aria-labelledby="totals-heading" className="space-y-3">
        <h2 id="totals-heading" className="text-lg font-semibold">
          Daily nutrition
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {nutrients.map(({ label, value, unit }) => (
            <Card key={label}>
              <CardContent className="p-4">
                <p className="text-sm text-muted-foreground">{label}</p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {value}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    {unit}
                  </span>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
      <QuickEntry key={`quick-${date}`} date={date} />
      <MealList
        key={`meals-${date}`}
        date={date}
        timeZone={timeZone}
        meals={meals}
      />
      <ActivityList
        key={`activities-${date}`}
        date={date}
        timeZone={timeZone}
        activities={activities}
      />
      <WeightSection
        key={`weight-${date}`}
        date={date}
        weight={weight}
        history={historyResult.ok ? historyResult.value.slice(0, 8) : []}
        historyError={
          historyResult.ok ? undefined : historyResult.error.message
        }
      />
    </main>
  );
}
