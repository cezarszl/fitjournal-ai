import "server-only";
import type { FoodProduct, MealTemplate, MealTemplateItem, PrismaClient } from "@/generated/prisma/client";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { foodNamesMatch } from "./name-matching";
import { createFoodProductSchema, createMealTemplateSchema, deleteFoodProductSchema, deleteMealTemplateSchema, saveMealAsTemplateSchema, updateFoodProductSchema, updateMealTemplateSchema } from "./schema";

type ResolveUser = (db: PrismaClient) => Promise<{ id: string } | null>;
export type FoodError = { code: "VALIDATION" | "NOT_FOUND" | "DATABASE"; message: string; issues?: { path: string; message: string }[] };
export type FoodResult<T> = { ok: true; value: T } | { ok: false; error: FoodError };
export type FoodProductView = Omit<FoodProduct, "referenceQuantity" | "calories" | "proteinG" | "carbsG" | "fatG" | "createdAt" | "updatedAt"> & { referenceQuantity: string; calories: string; proteinG: string; carbsG: string; fatG: string; createdAt: string; updatedAt: string };
export type TemplateItemView = Omit<MealTemplateItem, "quantity" | "calories" | "proteinG" | "carbsG" | "fatG"> & { quantity: string; calories: string; proteinG: string; carbsG: string; fatG: string };
export type MealTemplateView = Omit<MealTemplate, "createdAt" | "updatedAt"> & { createdAt: string; updatedAt: string; items: TemplateItemView[] };

const productView = (row: FoodProduct): FoodProductView => ({ ...row, referenceQuantity: row.referenceQuantity.toString(), calories: row.calories.toString(), proteinG: row.proteinG.toString(), carbsG: row.carbsG.toString(), fatG: row.fatG.toString(), createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() });
const templateView = (row: MealTemplate & { items: MealTemplateItem[] }): MealTemplateView => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(), items: row.items.map((item) => ({ ...item, quantity: item.quantity.toString(), calories: item.calories.toString(), proteinG: item.proteinG.toString(), carbsG: item.carbsG.toString(), fatG: item.fatG.toString() })) });
const selectItems = { items: { orderBy: { id: "asc" as const } } };

export function createFoodLibraryService(db: PrismaClient, resolveUser: ResolveUser = (client) => process.env.NODE_ENV === "production" ? Promise.resolve(null) : client.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { id: true } })) {
  async function userId() { return (await resolveUser(db))?.id ?? null; }
  async function verifyProducts(ids: (string | null)[], owner: string) {
    const unique = [...new Set(ids.filter((id): id is string => id !== null))];
    if (!unique.length) return true;
    const count = await db.foodProduct.count({ where: { id: { in: unique }, userId: owner } });
    return count === unique.length;
  }
  const invalid = (issues: { path: string; message: string }[]): FoodResult<never> => ({ ok: false, error: { code: "VALIDATION", message: "Review the submitted food library data.", issues } });
  const failed = (message = "Food library operation failed."): FoodResult<never> => ({ ok: false, error: { code: "DATABASE", message } });
  return {
    async listProducts(search = ""): Promise<FoodResult<FoodProductView[]>> {
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const q = search.trim().slice(0, 120); const rows = await db.foodProduct.findMany({ where: { userId: owner, ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { brand: { contains: q, mode: "insensitive" as const } }] } : {}) }, orderBy: [{ name: "asc" }, { brand: "asc" }] }); return { ok: true, value: rows.map(productView) }; }
      catch { return failed("Food products could not be loaded."); }
    },
    async createProduct(raw: unknown): Promise<FoodResult<FoodProductView>> {
      const parsed = createFoodProductSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const row = await db.foodProduct.create({ data: { ...parsed.data, userId: owner } }); return { ok: true, value: productView(row) }; }
      catch { return failed("Food product could not be saved."); }
    },
    async updateProduct(raw: unknown): Promise<FoodResult<FoodProductView>> {
      const parsed = updateFoodProductSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const { id, ...data } = parsed.data; const exists = await db.foodProduct.findFirst({ where: { id, userId: owner } }); if (!exists) return { ok: false, error: { code: "NOT_FOUND", message: "Food product not found." } }; const row = await db.foodProduct.update({ where: { id }, data }); return { ok: true, value: productView(row) }; }
      catch { return failed("Food product could not be updated."); }
    },
    async deleteProduct(raw: unknown): Promise<FoodResult<{ deleted: true }>> {
      const parsed = deleteFoodProductSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const result = await db.foodProduct.deleteMany({ where: { id: parsed.data.id, userId: owner } }); if (!result.count) return { ok: false, error: { code: "NOT_FOUND", message: "Food product not found." } }; return { ok: true, value: { deleted: true } }; }
      catch { return failed("Food product could not be deleted."); }
    },
    async findExactMatches(names: string[]): Promise<FoodResult<FoodProductView[]>> {
      try {
        const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user.");
        const candidates = [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(0, 50);
        if (!candidates.length) return { ok: true, value: [] };
        // The personal library is small. Match normalized full names locally so accent, whitespace,
        // punctuation, and explicit common aliases work without broad/fuzzy identity claims.
        const rows = await db.foodProduct.findMany({ where: { userId: owner }, orderBy: [{ name: "asc" }, { brand: "asc" }] });
        return { ok: true, value: rows.filter((product) => candidates.some((name) => foodNamesMatch(name, product.name))).map(productView) };
      } catch { return failed("Food products could not be matched."); }
    },
    async listTemplates(): Promise<FoodResult<MealTemplateView[]>> {
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const rows = await db.mealTemplate.findMany({ where: { userId: owner }, include: selectItems, orderBy: [{ name: "asc" }, { createdAt: "desc" }] }); return { ok: true, value: rows.map(templateView) }; }
      catch { return failed("Saved meals could not be loaded."); }
    },
    async getTemplate(id: string): Promise<FoodResult<MealTemplateView>> {
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const row = await db.mealTemplate.findFirst({ where: { id, userId: owner }, include: selectItems }); return row ? { ok: true, value: templateView(row) } : { ok: false, error: { code: "NOT_FOUND", message: "Saved meal not found." } }; }
      catch { return failed("Saved meal could not be loaded."); }
    },
    async createTemplate(raw: unknown): Promise<FoodResult<MealTemplateView>> {
      const parsed = createMealTemplateSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); if (!await verifyProducts(parsed.data.items.map((i) => i.foodProductId), owner)) return invalid([{ path: "items", message: "A selected food product is unavailable." }]); const row = await db.mealTemplate.create({ data: { ...parsed.data, userId: owner, items: { create: parsed.data.items } }, include: selectItems }); return { ok: true, value: templateView(row) }; }
      catch { return failed("Saved meal could not be created."); }
    },
    async updateTemplate(raw: unknown): Promise<FoodResult<MealTemplateView>> {
      const parsed = updateMealTemplateSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); if (!await verifyProducts(parsed.data.items.map((i) => i.foodProductId), owner)) return invalid([{ path: "items", message: "A selected food product is unavailable." }]); const { id, items, ...data } = parsed.data; const exists = await db.mealTemplate.findFirst({ where: { id, userId: owner } }); if (!exists) return { ok: false, error: { code: "NOT_FOUND", message: "Saved meal not found." } }; const row = await db.mealTemplate.update({ where: { id }, data: { ...data, items: { deleteMany: {}, create: items } }, include: selectItems }); return { ok: true, value: templateView(row) }; }
      catch { return failed("Saved meal could not be updated."); }
    },
    async deleteTemplate(raw: unknown): Promise<FoodResult<{ deleted: true }>> {
      const parsed = deleteMealTemplateSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const result = await db.mealTemplate.deleteMany({ where: { id: parsed.data.id, userId: owner } }); if (!result.count) return { ok: false, error: { code: "NOT_FOUND", message: "Saved meal not found." } }; return { ok: true, value: { deleted: true } }; }
      catch { return failed("Saved meal could not be deleted."); }
    },
    async saveMealAsTemplate(raw: unknown): Promise<FoodResult<MealTemplateView>> {
      const parsed = saveMealAsTemplateSchema.safeParse(raw); if (!parsed.success) return invalid(parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
      try { const owner = await userId(); if (!owner) return failed("Run pnpm db:seed to create the local user."); const meal = await db.meal.findFirst({ where: { id: parsed.data.mealId, dailyLog: { userId: owner } }, include: { items: true } }); if (!meal) return { ok: false, error: { code: "NOT_FOUND", message: "Meal not found." } }; const row = await db.mealTemplate.create({ data: { userId: owner, name: parsed.data.name, description: parsed.data.description, items: { create: meal.items.map((item) => ({ foodProductId: item.foodProductId, nutritionSource: item.nutritionSource, ingredientName: item.name, quantity: item.quantity, unit: item.unit, calories: item.calories, proteinG: item.proteinG, carbsG: item.carbsG, fatG: item.fatG, isEstimate: item.isEstimate })) } }, include: selectItems }); return { ok: true, value: templateView(row) }; }
      catch { return failed("Meal could not be saved as a template."); }
    },
  };
}
