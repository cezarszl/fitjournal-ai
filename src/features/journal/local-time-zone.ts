import "server-only";
import { prisma } from "@/lib/db/prisma";
import { LOCAL_USER_ID } from "@/lib/db/local-user";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/dates/calendar-date";

export async function localTimeZone(): Promise<string> {
  const user = await prisma.user.findUnique({ where: { id: LOCAL_USER_ID }, select: { timeZone: true } });
  if (!user) return DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(user.timeZone)) throw new Error("The local user's timezone is invalid");
  return user.timeZone;
}
