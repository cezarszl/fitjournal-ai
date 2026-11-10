import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { LOCAL_USER_ID } from "../src/lib/db/local-user";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed PostgreSQL");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const userId = LOCAL_USER_ID;
const day = new Date("2026-11-09T00:00:00.000Z");

async function main() {
  await prisma.$transaction(async (tx) => {
    await tx.user.upsert({
      where: { id: userId },
      create: { id: userId, timeZone: "Europe/Berlin" },
      update: {},
    });

    const dailyLog = await tx.dailyLog.upsert({
      where: { userId_date: { userId, date: day } },
      create: { userId, date: day },
      update: {},
    });

    const meal = await tx.meal.upsert({
      where: { id: "sample-breakfast" },
      create: {
        id: "sample-breakfast",
        dailyLogId: dailyLog.id,
        name: "Breakfast",
        eatenAt: new Date("2026-11-09T07:00:00.000Z"),
      },
      update: {},
    });

    await tx.mealItem.upsert({
      where: { id: "sample-oats" },
      create: {
        id: "sample-oats",
        mealId: meal.id,
        name: "Oats",
        quantity: "80",
        unit: "g",
        calories: "311.20",
        proteinG: "13.52",
        carbsG: "53.04",
        fatG: "5.52",
        isEstimate: true,
      },
      update: {},
    });

    await tx.mealItem.upsert({
      where: { id: "sample-milk" },
      create: {
        id: "sample-milk",
        mealId: meal.id,
        name: "Milk",
        quantity: "200",
        unit: "ml",
        calories: "100.00",
        proteinG: "6.80",
        carbsG: "9.60",
        fatG: "4.00",
        isEstimate: true,
      },
      update: {},
    });

    await tx.activity.upsert({
      where: { id: "sample-run" },
      create: {
        id: "sample-run",
        userId,
        dailyLogId: dailyLog.id,
        type: "RUN",
        startedAt: new Date("2026-11-09T08:00:00.000Z"),
        durationMinutes: 30,
        distanceKm: "5.000",
        caloriesBurned: "300.00",
        energyIsEstimate: true,
      },
      update: {},
    });

    await tx.weightEntry.upsert({
      where: { userId_date: { userId, date: day } },
      create: { userId, date: day, weightKg: "75.00" },
      update: {},
    });
  });

  console.log("Local sample data is present.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
