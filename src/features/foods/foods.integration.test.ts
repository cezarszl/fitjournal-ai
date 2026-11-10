import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { createJournalService } from "@/features/journal/service";
import { requireTestDatabaseUrl } from "../../../prisma/test-db-guard";
import { createFoodLibraryService } from "./service";
import { templateToMealDraft } from "./template-mapping";

describe("food library and template persistence on the isolated test database", () => {
  let db: PrismaClient; let userA: string; let userB: string;
  let foodsA: ReturnType<typeof createFoodLibraryService>; let foodsB: ReturnType<typeof createFoodLibraryService>;
  let journalA: ReturnType<typeof createJournalService>;
  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: requireTestDatabaseUrl() }) }); await db.$connect();
    userA = `foods-${randomUUID()}`; userB = `foods-${randomUUID()}`;
    await db.user.createMany({ data: [{ id: userA }, { id: userB }] });
    foodsA = createFoodLibraryService(db, () => db.user.findUnique({ where: { id: userA }, select: { id: true } }));
    foodsB = createFoodLibraryService(db, () => db.user.findUnique({ where: { id: userB }, select: { id: true } }));
    journalA = createJournalService(db, () => db.user.findUnique({ where: { id: userA }, select: { id: true, timeZone: true } }));
  });
  afterAll(async () => { await db?.$disconnect(); });

  it("scopes product and template CRUD to the resolved owner", async () => {
    const product = await foodsA.createProduct({ name: "Oats", brand: "Local", referenceQuantity: "100", referenceUnit: "G", calories: "370", proteinG: "13", carbsG: "60", fatG: "7", nutritionSource: "USER_LABEL" });
    expect(product.ok).toBe(true);
    if (!product.ok) return;
    expect((await foodsB.updateProduct({ id: product.value.id, name: "stolen", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "1", proteinG: "1", carbsG: "1", fatG: "1", nutritionSource: "USER_LABEL" })).ok).toBe(false);
    expect((await foodsB.deleteProduct({ id: product.value.id })).ok).toBe(false);
    const template = await foodsA.createTemplate({ name: "Oat bowl", description: null, items: [{ foodProductId: product.value.id, nutritionSource: "USER_LABEL", ingredientName: "Oats", quantity: "50", unit: "g", calories: "185", proteinG: "6.5", carbsG: "30", fatG: "3.5", isEstimate: false }] });
    expect(template.ok).toBe(true);
    if (!template.ok) return;
    expect((await foodsB.getTemplate(template.value.id)).ok).toBe(false);
    const renamed = await foodsA.updateTemplate({ id: template.value.id, name: "Breakfast oats", description: null, items: template.value.items.map(({ id: _id, templateId: _templateId, ...item }) => { void _id; void _templateId; return item; }) });
    expect(renamed.ok && renamed.value.name).toBe("Breakfast oats");
  });

  it("keeps full-quantity historical and template snapshots when a linked product is edited or deleted", async () => {
    const product = await foodsA.createProduct({ name: "Milk", brand: null, referenceQuantity: "100", referenceUnit: "ML", calories: "60", proteinG: "3", carbsG: "5", fatG: "3", nutritionSource: "USER_LABEL" });
    if (!product.ok) throw new Error(product.error.message);
    const template = await foodsA.createTemplate({ name: "Milk glass", description: null, items: [{ foodProductId: product.value.id, nutritionSource: "USER_LABEL", ingredientName: "Milk", quantity: "250", unit: "ml", calories: "150", proteinG: "7.5", carbsG: "12.5", fatG: "7.5", isEstimate: false }] });
    if (!template.ok) throw new Error(template.error.message);
    const templateView = await foodsA.getTemplate(template.value.id);
    if (!templateView.ok) throw new Error(templateView.error.message);
    const meal = await journalA.createMeal(templateToMealDraft(templateView.value, "2026-11-10"));
    if (!meal.ok) throw new Error(meal.error.message);
    const changed = await foodsA.updateProduct({ id: product.value.id, name: "Milk changed", brand: null, referenceQuantity: "100", referenceUnit: "ML", calories: "99", proteinG: "8", carbsG: "9", fatG: "10", nutritionSource: "ESTIMATE" });
    expect(changed.ok).toBe(true);
    const historicalBeforeDelete = await db.mealItem.findFirst({ where: { id: meal.value.items[0].id }, select: { calories: true, proteinG: true, foodProductId: true, nutritionSource: true } });
    expect(historicalBeforeDelete && { ...historicalBeforeDelete, calories: historicalBeforeDelete.calories.toString(), proteinG: historicalBeforeDelete.proteinG.toString() }).toMatchObject({ calories: "150", proteinG: "7.5", foodProductId: product.value.id, nutritionSource: "USER_LABEL" });
    expect((await foodsA.deleteProduct({ id: product.value.id })).ok).toBe(true);
    const historicalAfterDelete = await db.mealItem.findFirst({ where: { id: meal.value.items[0].id }, select: { calories: true, proteinG: true, foodProductId: true, nutritionSource: true } });
    expect(historicalAfterDelete && { ...historicalAfterDelete, calories: historicalAfterDelete.calories.toString(), proteinG: historicalAfterDelete.proteinG.toString() }).toMatchObject({ calories: "150", proteinG: "7.5", foodProductId: null, nutritionSource: "USER_LABEL" });
    const retained = await foodsA.getTemplate(template.value.id);
    expect(retained.ok && retained.value.items[0]).toMatchObject({ foodProductId: null, calories: "150", proteinG: "7.5" });
  });

  it("rejects linking another user's product even when its ID is supplied to a meal write", async () => {
    const product = await foodsB.createProduct({ name: "Private yogurt", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "50", proteinG: "5", carbsG: "4", fatG: "1", nutritionSource: "USER_LABEL" });
    if (!product.ok) throw new Error(product.error.message);
    const result = await journalA.createMeal({ date: "2026-11-11", name: "Yogurt", items: [{ foodProductId: product.value.id, name: "Yogurt", quantity: "100", unit: "g", calories: "50", proteinG: "5", carbsG: "4", fatG: "1", isEstimate: false }] });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
  });

  it("atomically approves AI meals, new estimated products, and an opted-in template with stable snapshots", async () => {
    const date = "2026-12-12";
    const result = await journalA.approveEntriesAtomically({
      date,
      meals: [{ date, name: "AI lunch", items: [{ name: "Rice", quantity: "250", unit: "g", calories: "250", proteinG: "20", carbsG: "30", fatG: "10", isEstimate: true, foodProductId: null, nutritionSource: null }] }],
      activities: [],
      foods: [{ mealIndex: 0, itemIndex: 0, name: "AI Rice", brand: "Test brand", referenceQuantity: "100", referenceUnit: "G", calories: "100.00", proteinG: "8.00", carbsG: "12.00", fatG: "4.00" }],
      saveTemplate: { mealIndex: 0, name: "AI lunch reusable" },
    });
    expect(result.ok && result.value).toMatchObject({ productsSaved: 1, templateSaved: true, meals: [{ items: [{ quantity: "250", calories: "250", isEstimate: true, nutritionSource: "ESTIMATE" }] }] });
    const product = await db.foodProduct.findFirst({ where: { userId: userA, name: "AI Rice" } });
    expect(product && { ...product, referenceQuantity: product.referenceQuantity.toString(), calories: product.calories.toString(), proteinG: product.proteinG.toString() }).toMatchObject({ referenceQuantity: "100", referenceUnit: "G", calories: "100", proteinG: "8", nutritionSource: "ESTIMATE" });
    const template = await foodsA.listTemplates();
    expect(template.ok && template.value.find((item) => item.name === "AI lunch reusable")?.items[0]).toMatchObject({ foodProductId: product?.id, quantity: "250", calories: "250", nutritionSource: "ESTIMATE", isEstimate: true });
    const duplicateTemplate = await journalA.approveEntriesAtomically({
      date: "2026-12-15",
      meals: [{ date: "2026-12-15", name: "Another meal", items: [{ name: "Apple", quantity: "100", unit: "g", calories: "50", proteinG: "1", carbsG: "10", fatG: "1", isEstimate: true, foodProductId: null, nutritionSource: null }] }],
      activities: [], foods: [], saveTemplate: { mealIndex: 0, name: "ai lunch reusable" },
    });
    expect(duplicateTemplate).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await db.dailyLog.findUnique({ where: { userId_date: { userId: userA, date: new Date("2026-12-15T00:00:00.000Z") } } })).toBeNull();
  });

  it("rolls back a newly proposed product when a later owned-product check fails", async () => {
    const foreign = await foodsB.createProduct({ name: "Foreign product", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "10", proteinG: "1", carbsG: "1", fatG: "1", nutritionSource: "USER_LABEL" });
    if (!foreign.ok) throw new Error(foreign.error.message);
    const date = "2026-12-13";
    const result = await journalA.approveEntriesAtomically({
      date,
      meals: [{ date, name: "Should roll back", items: [
        { name: "New AI product", quantity: "100", unit: "g", calories: "10", proteinG: "1", carbsG: "1", fatG: "1", isEstimate: true, foodProductId: null, nutritionSource: null },
        { name: "Foreign product", quantity: "100", unit: "g", calories: "10", proteinG: "1", carbsG: "1", fatG: "1", isEstimate: false, foodProductId: foreign.value.id, nutritionSource: "USER_LABEL" },
      ] }],
      activities: [],
      foods: [{ mealIndex: 0, itemIndex: 0, name: "New AI product", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "10", proteinG: "1", carbsG: "1", fatG: "1" }],
      saveTemplate: null,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "VALIDATION" } });
    expect(await db.foodProduct.findFirst({ where: { userId: userA, name: "New AI product" } })).toBeNull();
    expect(await db.dailyLog.findUnique({ where: { userId_date: { userId: userA, date: new Date(`${date}T00:00:00.000Z`) } } })).toBeNull();
  });

  it("rejects duplicate library additions and templates without saving the journal", async () => {
    const duplicate = await foodsA.createProduct({ name: "Banana", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "89", proteinG: "1.1", carbsG: "22.8", fatG: "0.3", nutritionSource: "ESTIMATE" });
    if (!duplicate.ok) throw new Error(duplicate.error.message);
    const date = "2026-12-14";
    const result = await journalA.approveEntriesAtomically({
      date,
      meals: [{ date, name: "Banana snack", items: [{ name: "Banana", quantity: "100", unit: "g", calories: "89", proteinG: "1.1", carbsG: "22.8", fatG: "0.3", isEstimate: true, foodProductId: null, nutritionSource: null }] }],
      activities: [],
      foods: [{ mealIndex: 0, itemIndex: 0, name: "banany", brand: null, referenceQuantity: "100", referenceUnit: "G", calories: "89", proteinG: "1.1", carbsG: "22.8", fatG: "0.3" }],
      saveTemplate: null,
    });
    expect(result).toMatchObject({ ok: false, error: { code: "CONFLICT" } });
    expect(await db.dailyLog.findUnique({ where: { userId_date: { userId: userA, date: new Date(`${date}T00:00:00.000Z`) } } })).toBeNull();
  });
});
