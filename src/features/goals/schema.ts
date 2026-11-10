import { z } from "zod";

const positiveDecimal = (integerDigits: number, decimalDigits: number) => z.string().trim()
  .regex(new RegExp(`^\\d{1,${integerDigits}}(?:\\.\\d{1,${decimalDigits}})?$`), "Enter a decimal value within the supported precision")
  .refine((value) => !/^0(?:\.0+)?$/.test(value), "Value must be greater than zero").nullable();
export const goalsSchema = z.strictObject({
  dailyCalories: positiveDecimal(8, 2),
  dailyProteinG: positiveDecimal(8, 2),
  dailyCarbsG: positiveDecimal(8, 2),
  dailyFatG: positiveDecimal(8, 2),
  targetWeightKg: positiveDecimal(4, 2),
  weeklyRunningDistanceKm: positiveDecimal(7, 3),
});
export type GoalsInput = z.infer<typeof goalsSchema>;
