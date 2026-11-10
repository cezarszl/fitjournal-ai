-- CreateEnum
CREATE TYPE "FoodReferenceUnit" AS ENUM ('G', 'ML');

-- CreateEnum
CREATE TYPE "NutritionSource" AS ENUM ('USER_LABEL', 'ESTIMATE');

-- AlterTable
ALTER TABLE "MealItem" ADD COLUMN     "foodProductId" TEXT,
ADD COLUMN     "nutritionSource" "NutritionSource";

-- CreateTable
CREATE TABLE "FoodProduct" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "referenceQuantity" DECIMAL(10,3) NOT NULL,
    "referenceUnit" "FoodReferenceUnit" NOT NULL,
    "calories" DECIMAL(10,2) NOT NULL,
    "proteinG" DECIMAL(10,2) NOT NULL,
    "carbsG" DECIMAL(10,2) NOT NULL,
    "fatG" DECIMAL(10,2) NOT NULL,
    "nutritionSource" "NutritionSource" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FoodProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealTemplate" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "MealTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MealTemplateItem" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "foodProductId" TEXT,
    "ingredientName" TEXT NOT NULL,
    "quantity" DECIMAL(10,3) NOT NULL,
    "unit" TEXT NOT NULL,
    "calories" DECIMAL(10,2) NOT NULL,
    "proteinG" DECIMAL(10,2) NOT NULL,
    "carbsG" DECIMAL(10,2) NOT NULL,
    "fatG" DECIMAL(10,2) NOT NULL,
    "isEstimate" BOOLEAN NOT NULL DEFAULT false,
    "nutritionSource" "NutritionSource",

    CONSTRAINT "MealTemplateItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FoodProduct_userId_name_idx" ON "FoodProduct"("userId", "name");

-- CreateIndex
CREATE INDEX "MealTemplate_userId_name_idx" ON "MealTemplate"("userId", "name");

-- CreateIndex
CREATE INDEX "MealTemplateItem_templateId_idx" ON "MealTemplateItem"("templateId");

-- CreateIndex
CREATE INDEX "MealTemplateItem_foodProductId_idx" ON "MealTemplateItem"("foodProductId");

-- CreateIndex
CREATE INDEX "MealItem_foodProductId_idx" ON "MealItem"("foodProductId");

-- AddForeignKey
ALTER TABLE "FoodProduct" ADD CONSTRAINT "FoodProduct_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealTemplate" ADD CONSTRAINT "MealTemplate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealTemplateItem" ADD CONSTRAINT "MealTemplateItem_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MealTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealTemplateItem" ADD CONSTRAINT "MealTemplateItem_foodProductId_fkey" FOREIGN KEY ("foodProductId") REFERENCES "FoodProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MealItem" ADD CONSTRAINT "MealItem_foodProductId_fkey" FOREIGN KEY ("foodProductId") REFERENCES "FoodProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;
