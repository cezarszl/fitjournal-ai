-- CreateTable
CREATE TABLE "UserGoals" (
    "userId" TEXT NOT NULL,
    "dailyCalories" DECIMAL(10,2),
    "dailyProteinG" DECIMAL(10,2),
    "dailyCarbsG" DECIMAL(10,2),
    "dailyFatG" DECIMAL(10,2),
    "targetWeightKg" DECIMAL(6,2),
    "weeklyRunningDistanceKm" DECIMAL(10,3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "UserGoals_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "UserGoals" ADD CONSTRAINT "UserGoals_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
