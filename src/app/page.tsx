import { redirect } from "next/navigation";
import { localTimeZone } from "@/features/journal/local-time-zone";
import { todayInTimeZone } from "@/lib/dates/calendar-date";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  return redirect(`/journal/${todayInTimeZone(await localTimeZone())}`);
}
