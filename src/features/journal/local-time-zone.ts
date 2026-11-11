import "server-only";
import { getAuthenticatedOwner } from "@/lib/auth-owner";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "@/lib/dates/calendar-date";

export async function localTimeZone(): Promise<string> {
  const user = await getAuthenticatedOwner();
  if (!user) return DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(user.timeZone)) throw new Error("The local user's timezone is invalid");
  return user.timeZone;
}
