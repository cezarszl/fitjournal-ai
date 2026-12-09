import "server-only";

import { z } from "zod";
import { Prisma, type Activity, type Meal, type MealItem, type PrismaClient, type WeightEntry } from "@/generated/prisma/client";
import { createActivitySchema, deleteActivitySchema, updateActivitySchema } from "@/features/activities/schema";
import { createMealSchema, deleteMealSchema, updateMealSchema } from "@/features/meals/schema";
import { createWeightSchema, deleteWeightSchema, updateWeightSchema } from "@/features/weight/schema";
import {
  calendarDateSchema,
  fromDatabaseDate,
  instantFallsOnDate,
  isValidTimeZone,
  toDatabaseDate,
} from "@/lib/dates/calendar-date";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { dailyNutritionTotals, mealNutritionTotals, type NutritionTotals } from "@/lib/nutrition/totals";
import { foodNamesMatch, normalizeFoodName } from "@/features/foods/name-matching";
import { nutrientSchema } from "@/lib/validation/fields";
import { serializeZodIssues, type ValidationIssue } from "@/lib/validation/issue";

export type ErrorCode = "VALIDATION" | "NOT_FOUND" | "CONFLICT" | "LOCAL_USER_MISSING" | "INVALID_TIME_ZONE" | "DATABASE";
export type ServiceError = {
  code: ErrorCode;
  message: string;
  issues?: ValidationIssue[];
};
export type Result<T> = { ok: true; value: T } | { ok: false; error: ServiceError };

export type MealView = {
  id: string;
  date: string;
  name: string;
  eatenAt: string | null;
  notes: string | null;
  items: {
    id: string;
    name: string;
    quantity: string;
    unit: string;
    calories: string;
    proteinG: string;
    carbsG: string;
    fatG: string;
    isEstimate: boolean;
    foodProductId: string | null;
    nutritionSource: "USER_LABEL" | "ESTIMATE" | null;
  }[];
  totals: NutritionTotals;
};

export type ActivityView = {
  id: string;
  date: string;
  type: Activity["type"];
  startedAt: string | null;
  durationMinutes: number | null;
  durationSeconds: number | null;
  elapsedDurationSeconds: number | null;
  distanceKm: string | null;
  elevationGainM: string | null;
  caloriesBurned: string | null;
  energyIsEstimate: boolean;
  notes: string | null;
  source: "MANUAL" | "STRAVA";
  externalActivityId: string | null;
  sourceName: string | null;
};

export type WeightView = {
  id: string;
  date: string;
  weightKg: string;
  notes: string | null;
};

export type DailyJournal = {
  date: string;
  meals: MealView[];
  activities: ActivityView[];
  weight: WeightView | null;
  totals: NutritionTotals;
};

type UserContext = { id: string; timeZone: string };
type ResolveUser = (db: PrismaClient) => Promise<UserContext | null>;
type Transaction = Prisma.TransactionClient;

class ExpectedError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly issues?: ServiceError["issues"],
  ) {
    super(message);
  }
}

function errorResult(error: unknown): ServiceError {
  if (error instanceof ExpectedError) {
    return { code: error.code, message: error.message, issues: error.issues };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") return { code: "CONFLICT", message: "An entry already exists for this date" };
    if (error.code === "P2025") return { code: "NOT_FOUND", message: "Entry not found" };
  }
  return { code: "DATABASE", message: "The database operation failed" };
}

function mealView(meal: Meal & { items: MealItem[] }, date: string): MealView {
  return {
    id: meal.id,
    date,
    name: meal.name,
    eatenAt: meal.eatenAt?.toISOString() ?? null,
    notes: meal.notes,
    items: meal.items.map((item) => ({
      id: item.id,
      name: item.name,
      quantity: item.quantity.toString(),
      unit: item.unit,
      calories: item.calories.toString(),
      proteinG: item.proteinG.toString(),
      carbsG: item.carbsG.toString(),
      fatG: item.fatG.toString(),
      isEstimate: item.isEstimate,
      foodProductId: item.foodProductId,
      nutritionSource: item.nutritionSource,
    })),
    totals: mealNutritionTotals(meal.items),
  };
}

function activityView(activity: Activity, date: string): ActivityView {
  return {
    id: activity.id,
    date,
    type: activity.type,
    startedAt: activity.startedAt?.toISOString() ?? null,
    durationMinutes: activity.durationMinutes,
    durationSeconds: activity.durationSeconds,
    elapsedDurationSeconds: activity.elapsedDurationSeconds,
    distanceKm: activity.distanceKm?.toString() ?? null,
    elevationGainM: activity.elevationGainM?.toString() ?? null,
    caloriesBurned: activity.caloriesBurned?.toString() ?? null,
    energyIsEstimate: activity.energyIsEstimate,
    notes: activity.notes,
    source: activity.source,
    externalActivityId: activity.externalActivityId,
    sourceName: activity.sourceName,
  };
}

function weightView(weight: WeightEntry): WeightView {
  return {
    id: weight.id,
    date: fromDatabaseDate(weight.date),
    weightKg: weight.weightKg.toString(),
    notes: weight.notes,
  };
}

function requireMatchingDay(instant: string | null | undefined, date: string, timeZone: string, path: string) {
  if (instant && !instantFallsOnDate(instant, date, timeZone)) {
    throw new ExpectedError("VALIDATION", "Event time is outside the selected journal date", [
      { path, message: `The time must fall on ${date} in ${timeZone}` },
    ]);
  }
}

async function transactionWithDayRetry<T>(db: PrismaClient, work: (tx: Transaction) => Promise<T>, serializable = false): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await db.$transaction(work, serializable ? { isolationLevel: Prisma.TransactionIsolationLevel.Serializable } : undefined);
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2002" || error.code === "P2034");
      if (!retryable || attempt === 2) throw error;
    }
  }
  throw new Error("Transaction retry limit reached");
}

async function getOrCreateDay(tx: Transaction, userId: string, date: string) {
  const day = toDatabaseDate(date);
  return tx.dailyLog.upsert({
    where: { userId_date: { userId, date: day } },
    create: { userId, date: day },
    update: {},
  });
}

async function mealItemsWithTrustedSources(tx: Transaction, userId: string, data: z.output<typeof createMealSchema>["items"]) {
  const ids = [...new Set(data.map((item) => item.foodProductId).filter((id): id is string => id !== null))];
  const products = ids.length ? await tx.foodProduct.findMany({ where: { id: { in: ids }, userId }, select: { id: true, nutritionSource: true } }) : [];
  if (products.length !== ids.length) throw new ExpectedError("VALIDATION", "A selected food product is unavailable", [{ path: "items.foodProductId", message: "Choose a product in your local food library." }]);
  const byId = new Map(products.map((product) => [product.id, product.nutritionSource]));
  return data.map((item) => ({ ...item, nutritionSource: item.foodProductId ? byId.get(item.foodProductId)! : item.nutritionSource ?? null }));
}

async function createMealInDay(tx: Transaction, userId: string, dailyLogId: string, data: z.output<typeof createMealSchema>) {
  const items = await mealItemsWithTrustedSources(tx, userId, data.items);
  return tx.meal.create({
    data: {
      dailyLogId, name: data.name, eatenAt: data.eatenAt ? new Date(data.eatenAt) : null,
      notes: data.notes ?? null, items: { create: items },
    },
    include: { items: true },
  });
}

async function createActivityInDay(tx: Transaction, userId: string, dailyLogId: string, data: z.output<typeof createActivitySchema>) {
  return tx.activity.create({
    data: {
      userId, dailyLogId, type: data.type, startedAt: data.startedAt ? new Date(data.startedAt) : null,
      durationMinutes: data.durationMinutes ?? null, distanceKm: data.distanceKm ?? null,
      caloriesBurned: data.caloriesBurned ?? null, energyIsEstimate: data.energyIsEstimate,
      notes: data.notes ?? null,
    },
  });
}

const createEntriesSchema = z.strictObject({
  date: calendarDateSchema,
  meals: z.array(createMealSchema).max(5),
  activities: z.array(createActivitySchema).max(5),
}).refine((data) => data.meals.length + data.activities.length > 0, "Select at least one entry");
const approvedFoodSchema = z.strictObject({
  mealIndex: z.number().int().min(0).max(4), itemIndex: z.number().int().min(0).max(19),
  name: z.string().trim().min(1).max(120), brand: z.string().trim().max(120).nullable(),
  referenceQuantity: z.literal("100"), referenceUnit: z.enum(["G", "ML"]),
  calories: nutrientSchema, proteinG: nutrientSchema, carbsG: nutrientSchema, fatG: nutrientSchema,
});
const stravaImportSchema = z.strictObject({
  externalActivityId: z.string().regex(/^\d{1,16}$/),
  type: z.enum(["RUN", "TENNIS", "GYM", "BODYWEIGHT"]),
  date: calendarDateSchema,
  startedAt: z.iso.datetime({ offset: true }),
  durationSeconds: z.number().int().positive().max(86_400).nullable(),
  durationMinutes: z.number().int().positive().max(1440).nullable(),
  elapsedDurationSeconds: z.number().int().positive().max(86_400).nullable(),
  distanceKm: z.string().regex(/^\d+(\.\d{1,3})?$/).nullable(),
  elevationGainM: z.string().regex(/^\d+(\.\d{1,2})?$/).nullable(),
  sourceName: z.string().trim().min(1).max(300),
  sourceActivityType: z.string().max(80).nullable(),
  sourceSportType: z.string().max(80).nullable(),
  sourceUpdatedAt: z.iso.datetime({ offset: true }).nullable(),
  confirmPossibleDuplicate: z.boolean().default(false),
});
const stravaIdsSchema = z.array(z.string().regex(/^\d{1,16}$/)).max(20);
const stravaIdSchema = z.strictObject({ externalActivityId: z.string().regex(/^\d{1,16}$/) });
const approveEntriesSchema = z.strictObject({
  date: calendarDateSchema,
  meals: z.array(createMealSchema).max(5), activities: z.array(createActivitySchema).max(5),
  foods: z.array(approvedFoodSchema).max(100).default([]),
  saveTemplate: z.strictObject({ mealIndex: z.number().int().min(0).max(4), name: z.string().trim().min(1).max(120) }).nullable().default(null),
}).refine((data) => data.meals.length + data.activities.length > 0, "Select at least one entry");

export function createJournalService(
  db: PrismaClient,
  resolveUser: ResolveUser = (client) => process.env.NODE_ENV === "production"
    ? Promise.resolve(null)
    : client.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true, timeZone: true } }),
) {
  async function execute<S extends z.ZodType, T>(
    schema: S,
    input: unknown,
    action: (data: z.output<S>, user: UserContext) => Promise<T>,
  ): Promise<Result<T>> {
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "VALIDATION",
          message: "Invalid input",
          issues: serializeZodIssues(parsed.error.issues),
        },
      };
    }

    try {
      const user = await resolveUser(db);
      if (!user) throw new ExpectedError("LOCAL_USER_MISSING", "Run pnpm db:seed to create the local user");
      if (!isValidTimeZone(user.timeZone)) {
        throw new ExpectedError("INVALID_TIME_ZONE", "The user's configured timezone is invalid");
      }
      return { ok: true, value: await action(parsed.data, user) };
    } catch (error) {
      return { ok: false, error: errorResult(error) };
    }
  }

  return {
    getDailyJournal(input: unknown): Promise<Result<DailyJournal>> {
      return execute(z.strictObject({ date: calendarDateSchema }), input, async ({ date }, user) => {
        const day = toDatabaseDate(date);
        const [dailyLog, weight] = await Promise.all([
          db.dailyLog.findUnique({
            where: { userId_date: { userId: user.id, date: day } },
            include: {
              meals: { include: { items: true }, orderBy: { createdAt: "asc" } },
              activities: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } },
            },
          }),
          db.weightEntry.findUnique({ where: { userId_date: { userId: user.id, date: day } } }),
        ]);
        const meals = dailyLog?.meals ?? [];
        return {
          date,
          meals: meals.map((meal) => mealView(meal, date)),
          activities: (dailyLog?.activities ?? []).map((activity) => activityView(activity, date)),
          weight: weight ? weightView(weight) : null,
          totals: dailyNutritionTotals(meals),
        };
      });
    },

    createMeal(input: unknown): Promise<Result<MealView>> {
      return execute(createMealSchema, input, async (data, user) => {
        requireMatchingDay(data.eatenAt, data.date, user.timeZone, "eatenAt");
        const meal = await transactionWithDayRetry(db, async (tx) => {
          const day = await getOrCreateDay(tx, user.id, data.date);
          return createMealInDay(tx, user.id, day.id, data);
        });
        return mealView(meal, data.date);
      });
    },

    updateMeal(input: unknown): Promise<Result<MealView>> {
      return execute(updateMealSchema, input, async (data, user) => {
        requireMatchingDay(data.eatenAt, data.date, user.timeZone, "eatenAt");
        const meal = await transactionWithDayRetry(db, async (tx) => {
          const owned = await tx.meal.findFirst({ where: { id: data.id, dailyLog: { userId: user.id } } });
          if (!owned) throw new ExpectedError("NOT_FOUND", "Meal not found");
          const day = await getOrCreateDay(tx, user.id, data.date);
          const items = await mealItemsWithTrustedSources(tx, user.id, data.items);
          return tx.meal.update({
            where: { id: owned.id },
            data: {
              dailyLogId: day.id,
              name: data.name,
              eatenAt: data.eatenAt ? new Date(data.eatenAt) : null,
              notes: data.notes ?? null,
              items: { deleteMany: {}, create: items },
            },
            include: { items: true },
          });
        });
        return mealView(meal, data.date);
      });
    },

    deleteMeal(input: unknown): Promise<Result<{ deleted: true }>> {
      return execute(deleteMealSchema, input, async ({ id }, user) => {
        const result = await db.meal.deleteMany({ where: { id, dailyLog: { userId: user.id } } });
        if (result.count === 0) throw new ExpectedError("NOT_FOUND", "Meal not found");
        return { deleted: true };
      });
    },

    createActivity(input: unknown): Promise<Result<ActivityView>> {
      return execute(createActivitySchema, input, async (data, user) => {
        requireMatchingDay(data.startedAt, data.date, user.timeZone, "startedAt");
        const activity = await transactionWithDayRetry(db, async (tx) => {
          const day = await getOrCreateDay(tx, user.id, data.date);
          return createActivityInDay(tx, user.id, day.id, data);
        });
        return activityView(activity, data.date);
      });
    },

    createEntriesAtomically(input: unknown): Promise<Result<{ meals: MealView[]; activities: ActivityView[] }>> {
      return execute(createEntriesSchema, input, async (data, user) => {
        for (const meal of data.meals) {
          if (meal.date !== data.date) throw new ExpectedError("VALIDATION", "Meal date differs from selected date");
          requireMatchingDay(meal.eatenAt, data.date, user.timeZone, "eatenAt");
        }
        for (const activity of data.activities) {
          if (activity.date !== data.date) throw new ExpectedError("VALIDATION", "Activity date differs from selected date");
          requireMatchingDay(activity.startedAt, data.date, user.timeZone, "startedAt");
        }
        const created = await transactionWithDayRetry(db, async (tx) => {
          const day = await getOrCreateDay(tx, user.id, data.date);
          const meals = [];
          const activities = [];
          for (const meal of data.meals) meals.push(await createMealInDay(tx, user.id, day.id, meal));
          for (const activity of data.activities) activities.push(await createActivityInDay(tx, user.id, day.id, activity));
          return { meals, activities };
        });
        return {
          meals: created.meals.map((meal) => mealView(meal, data.date)),
          activities: created.activities.map((activity) => activityView(activity, data.date)),
        };
      });
    },

    approveEntriesAtomically(input: unknown): Promise<Result<{ meals: MealView[]; activities: ActivityView[]; productsSaved: number; templateSaved: boolean }>> {
      return execute(approveEntriesSchema, input, async (data, user) => {
        for (const meal of data.meals) {
          if (meal.date !== data.date) throw new ExpectedError("VALIDATION", "Meal date differs from selected date");
          requireMatchingDay(meal.eatenAt, data.date, user.timeZone, "eatenAt");
        }
        for (const activity of data.activities) {
          if (activity.date !== data.date) throw new ExpectedError("VALIDATION", "Activity date differs from selected date");
          requireMatchingDay(activity.startedAt, data.date, user.timeZone, "startedAt");
        }
        const productKeys = new Set<string>();
        for (const product of data.foods) {
          const key = `${product.mealIndex}:${product.itemIndex}`;
          if (productKeys.has(key)) throw new ExpectedError("VALIDATION", "An ingredient can only create one product");
          productKeys.add(key);
          if (!data.meals[product.mealIndex]?.items[product.itemIndex]) throw new ExpectedError("VALIDATION", "A saved product must refer to a reviewed meal ingredient");
        }
        if (data.saveTemplate && !data.meals[data.saveTemplate.mealIndex]) throw new ExpectedError("VALIDATION", "Choose a meal to save as a template");

        const created = await transactionWithDayRetry(db, async (tx) => {
          const existingProducts = await tx.foodProduct.findMany({ where: { userId: user.id }, select: { name: true } });
          for (const product of data.foods) {
            if (existingProducts.some((existing) => foodNamesMatch(product.name, existing.name))) {
              throw new ExpectedError("CONFLICT", `“${product.name}” may already be in your Food Library. Select that product instead; no entries were saved.`);
            }
            existingProducts.push({ name: product.name });
          }
          if (data.saveTemplate) {
            const templates = await tx.mealTemplate.findMany({ where: { userId: user.id }, select: { name: true } });
            if (templates.some((template) => normalizeFoodName(data.saveTemplate!.name) === normalizeFoodName(template.name))) {
              throw new ExpectedError("CONFLICT", `A saved meal named “${data.saveTemplate.name}” already exists. Rename it before approval.`);
            }
          }

          const productIds = new Map<string, string>();
          for (const product of data.foods) {
            const row = await tx.foodProduct.create({ data: {
              userId: user.id, name: product.name, brand: product.brand,
              referenceQuantity: "100", referenceUnit: product.referenceUnit,
              calories: product.calories, proteinG: product.proteinG, carbsG: product.carbsG, fatG: product.fatG,
              nutritionSource: "ESTIMATE",
            }, select: { id: true } });
            productIds.set(`${product.mealIndex}:${product.itemIndex}`, row.id);
          }

          const mealsToSave = data.meals.map((meal, mealIndex) => ({ ...meal, items: meal.items.map((item, itemIndex) => {
            const productId = productIds.get(`${mealIndex}:${itemIndex}`);
            return productId ? { ...item, foodProductId: productId, nutritionSource: "ESTIMATE" as const, isEstimate: true } : item;
          }) }));
          const day = await getOrCreateDay(tx, user.id, data.date);
          const meals = [];
          const activities = [];
          for (const meal of mealsToSave) meals.push(await createMealInDay(tx, user.id, day.id, meal));
          for (const activity of data.activities) activities.push(await createActivityInDay(tx, user.id, day.id, activity));

          if (data.saveTemplate) {
            const source = meals[data.saveTemplate.mealIndex];
            await tx.mealTemplate.create({ data: {
              userId: user.id, name: data.saveTemplate.name, description: null,
              items: { create: source.items.map((item) => ({
                foodProductId: item.foodProductId, nutritionSource: item.nutritionSource,
                ingredientName: item.name, quantity: item.quantity, unit: item.unit,
                calories: item.calories, proteinG: item.proteinG, carbsG: item.carbsG, fatG: item.fatG,
                isEstimate: item.isEstimate,
              })) },
            } });
          }
          return { meals, activities, productsSaved: productIds.size, templateSaved: Boolean(data.saveTemplate) };
        }, true);
        return {
          meals: created.meals.map((meal) => mealView(meal, data.date)),
          activities: created.activities.map((activity) => activityView(activity, data.date)),
          productsSaved: created.productsSaved,
          templateSaved: created.templateSaved,
        };
      });
    },

    updateActivity(input: unknown): Promise<Result<ActivityView>> {
      return execute(updateActivitySchema, input, async (data, user) => {
        requireMatchingDay(data.startedAt, data.date, user.timeZone, "startedAt");
        const activity = await transactionWithDayRetry(db, async (tx) => {
          const owned = await tx.activity.findFirst({ where: { id: data.id, userId: user.id, deletedAt: null } });
          if (!owned) throw new ExpectedError("NOT_FOUND", "Activity not found");
          const day = await getOrCreateDay(tx, user.id, data.date);
          return tx.activity.update({
            where: { id: owned.id },
            data: {
              dailyLogId: day.id,
              type: data.type,
              startedAt: data.startedAt ? new Date(data.startedAt) : null,
              durationMinutes: data.durationMinutes ?? null,
              durationSeconds: owned.source === "STRAVA" && data.durationMinutes === owned.durationMinutes
                ? owned.durationSeconds
                : data.durationMinutes == null ? null : data.durationMinutes * 60,
              distanceKm: data.distanceKm ?? null,
              caloriesBurned: data.caloriesBurned ?? null,
              energyIsEstimate: data.energyIsEstimate,
              notes: data.notes ?? null,
            },
          });
        });
        return activityView(activity, data.date);
      });
    },

    getStravaImportStates(input: unknown): Promise<Result<Record<string, "IMPORTED" | "DELETED">>> {
      return execute(stravaIdsSchema, input, async (ids, user) => {
        const rows = ids.length ? await db.activity.findMany({ where: { userId: user.id, externalActivityId: { in: ids } }, select: { externalActivityId: true, deletedAt: true } }) : [];
        return Object.fromEntries(rows.flatMap((row) => row.externalActivityId ? [[row.externalActivityId, row.deletedAt ? "DELETED" as const : "IMPORTED" as const]] : []));
      });
    },

    findPossibleManualDuplicate(input: unknown): Promise<Result<{ id: string; startedAt: string | null; distanceKm: string | null; durationSeconds: number | null } | null>> {
      return execute(stravaImportSchema, input, async (data, user) => {
        const date = toDatabaseDate(data.date);
        const candidates = await db.activity.findMany({ where: { userId: user.id, type: data.type, source: "MANUAL", deletedAt: null, dailyLog: { date } }, select: { id: true, startedAt: true, durationSeconds: true, durationMinutes: true, distanceKm: true } });
        const importedAt = new Date(data.startedAt).getTime();
        const importedDistance = data.distanceKm == null ? null : Number(data.distanceKm);
        const importedDuration = data.durationSeconds;
        const candidate = candidates.find((row) => {
          const timeClose = row.startedAt != null && Math.abs(row.startedAt.getTime() - importedAt) <= 10 * 60_000;
          const distance = row.distanceKm?.toNumber() ?? null;
          const distanceClose = distance != null && importedDistance != null && Math.abs(distance - importedDistance) <= Math.max(0.1, importedDistance * 0.03);
          const duration = row.durationSeconds ?? (row.durationMinutes == null ? null : row.durationMinutes * 60);
          const durationClose = duration != null && importedDuration != null && Math.abs(duration - importedDuration) <= Math.max(180, importedDuration * 0.1);
          return timeClose && (distanceClose || durationClose);
        });
        return candidate ? { id: candidate.id, startedAt: candidate.startedAt?.toISOString() ?? null, distanceKm: candidate.distanceKm?.toString() ?? null, durationSeconds: candidate.durationSeconds ?? (candidate.durationMinutes == null ? null : candidate.durationMinutes * 60) } : null;
      });
    },

    importStravaActivity(input: unknown): Promise<Result<ActivityView>> {
      return execute(stravaImportSchema, input, async (data, user) => {
        requireMatchingDay(data.startedAt, data.date, user.timeZone, "startedAt");
        const activity = await transactionWithDayRetry(db, async (tx) => {
          const existing = await tx.activity.findUnique({ where: { userId_externalActivityId: { userId: user.id, externalActivityId: data.externalActivityId } }, select: { deletedAt: true } });
          if (existing) throw new ExpectedError("CONFLICT", existing.deletedAt ? "This Strava activity was previously deleted. Use Restore explicitly to add it back." : "This Strava activity is already imported.");
          const date = toDatabaseDate(data.date);
          const manual = await tx.activity.findMany({ where: { userId: user.id, type: data.type, source: "MANUAL", deletedAt: null, dailyLog: { date } }, select: { id: true, startedAt: true, durationSeconds: true, durationMinutes: true, distanceKm: true } });
          const importedDistance = data.distanceKm == null ? null : Number(data.distanceKm);
          const importedAt = new Date(data.startedAt).getTime();
          const possible = manual.some((row) => {
            const timeClose = row.startedAt != null && Math.abs(row.startedAt.getTime() - importedAt) <= 10 * 60_000;
            const distance = row.distanceKm?.toNumber() ?? null;
            const distanceClose = distance != null && importedDistance != null && Math.abs(distance - importedDistance) <= Math.max(0.1, importedDistance * 0.03);
            const duration = row.durationSeconds ?? (row.durationMinutes == null ? null : row.durationMinutes * 60);
            const durationClose = duration != null && data.durationSeconds != null && Math.abs(duration - data.durationSeconds) <= Math.max(180, data.durationSeconds * 0.1);
            return timeClose && (distanceClose || durationClose);
          });
          if (possible && !data.confirmPossibleDuplicate) throw new ExpectedError("CONFLICT", "A similar manual activity may already exist. Confirm the possible duplicate before importing.");
          const day = await getOrCreateDay(tx, user.id, data.date);
          return tx.activity.create({ data: {
            userId: user.id, dailyLogId: day.id, type: data.type, source: "STRAVA", externalActivityId: data.externalActivityId,
            sourceName: data.sourceName, sourceActivityType: data.sourceActivityType, sourceSportType: data.sourceSportType,
            sourceStartedAt: new Date(data.startedAt), sourceUpdatedAt: data.sourceUpdatedAt ? new Date(data.sourceUpdatedAt) : null,
            startedAt: new Date(data.startedAt), durationMinutes: data.durationMinutes, durationSeconds: data.durationSeconds,
            elapsedDurationSeconds: data.elapsedDurationSeconds, distanceKm: data.distanceKm, elevationGainM: data.elevationGainM,
            caloriesBurned: null, energyIsEstimate: false, notes: null,
          } });
        });
        return activityView(activity, data.date);
      });
    },

    restoreDeletedStravaActivity(input: unknown): Promise<Result<ActivityView>> {
      return execute(stravaIdSchema, input, async ({ externalActivityId }, user) => {
        const existing = await db.activity.findUnique({ where: { userId_externalActivityId: { userId: user.id, externalActivityId } } });
        if (!existing || !existing.deletedAt) throw new ExpectedError("NOT_FOUND", "Deleted Strava activity not found");
        const restored = await db.activity.update({ where: { id: existing.id }, data: { deletedAt: null } });
        return activityView(restored, fromDatabaseDate((await db.dailyLog.findUniqueOrThrow({ where: { id: restored.dailyLogId }, select: { date: true } })).date));
      });
    },

    deleteActivity(input: unknown): Promise<Result<{ deleted: true }>> {
      return execute(deleteActivitySchema, input, async ({ id }, user) => {
        const owned = await db.activity.findFirst({ where: { id, userId: user.id, deletedAt: null }, select: { id: true, source: true } });
        if (!owned) throw new ExpectedError("NOT_FOUND", "Activity not found");
        if (owned.source === "STRAVA") {
          await db.activity.update({ where: { id: owned.id }, data: { deletedAt: new Date() } });
          return { deleted: true };
        }
        const result = await db.activity.deleteMany({ where: { id: owned.id, userId: user.id } });
        if (result.count === 0) throw new ExpectedError("NOT_FOUND", "Activity not found");
        return { deleted: true };
      });
    },

    createWeight(input: unknown): Promise<Result<WeightView>> {
      return execute(createWeightSchema, input, async (data, user) => {
        const weight = await db.weightEntry.create({
          data: { userId: user.id, date: toDatabaseDate(data.date), weightKg: data.weightKg, notes: data.notes ?? null },
        });
        return weightView(weight);
      });
    },

    updateWeight(input: unknown): Promise<Result<WeightView>> {
      return execute(updateWeightSchema, input, async (data, user) => {
        const weight = await db.$transaction(async (tx) => {
          const owned = await tx.weightEntry.findFirst({ where: { id: data.id, userId: user.id } });
          if (!owned) throw new ExpectedError("NOT_FOUND", "Weight entry not found");
          return tx.weightEntry.update({
            where: { id: owned.id },
            data: { date: toDatabaseDate(data.date), weightKg: data.weightKg, notes: data.notes ?? null },
          });
        });
        return weightView(weight);
      });
    },

    deleteWeight(input: unknown): Promise<Result<{ deleted: true }>> {
      return execute(deleteWeightSchema, input, async ({ id }, user) => {
        const result = await db.weightEntry.deleteMany({ where: { id, userId: user.id } });
        if (result.count === 0) throw new ExpectedError("NOT_FOUND", "Weight entry not found");
        return { deleted: true };
      });
    },

    getWeightHistory(): Promise<Result<WeightView[]>> {
      return execute(z.undefined(), undefined, async (_unused, user) => {
        const weights = await db.weightEntry.findMany({ where: { userId: user.id }, orderBy: { date: "desc" } });
        return weights.map(weightView);
      });
    },
  };
}
