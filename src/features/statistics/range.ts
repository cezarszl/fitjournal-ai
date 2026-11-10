import { z } from "zod";
import { calendarDateSchema, shiftCalendarDate } from "@/lib/dates/calendar-date";

export const statisticsRangeSchema = z.enum(["7d", "30d", "90d"]);
export type StatisticsRange = z.infer<typeof statisticsRangeSchema>;

const rangeDays: Record<StatisticsRange, number> = { "7d": 7, "30d": 30, "90d": 90 };

export type StatisticsPeriod = { range: StatisticsRange; startDate: string; endDate: string; dayCount: number };

export function statisticsPeriod(range: StatisticsRange, endDate: string): StatisticsPeriod {
  const validEnd = calendarDateSchema.parse(endDate);
  const dayCount = rangeDays[range];
  const startDate = shiftCalendarDate(validEnd, -(dayCount - 1));
  if (!startDate) throw new RangeError("Statistics date range is outside the supported calendar");
  return { range, startDate, endDate: validEnd, dayCount };
}

export function statisticsRangeHref(range: StatisticsRange): string {
  return `/statistics?range=${range}`;
}
