import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { isIsoDate, isIsoMonth, todayInAppTimeZone } from "@/lib/date";
import { getMealDatesForMonth } from "@/lib/repositories/meals";
import { MonthCalendar } from "@/components/month-calendar";
import { NavigationPrefetch } from "@/components/navigation-prefetch";
import { nextDay, previousDay } from "@/lib/date";
import { getBeastAchievementDatesForMonth,getBeastSettings } from "@/lib/repositories/beast";

export const runtime = "nodejs";

async function CalendarRecords({ userId, month, today, selectedDate,beastEnabled }: { userId: string; month: string; today: string; selectedDate?: string;beastEnabled:boolean }) {
  const [recordedDates,achievedDates] = await Promise.all([getMealDatesForMonth(userId, month),beastEnabled?getBeastAchievementDatesForMonth(userId,month):Promise.resolve(new Set<string>())]);
  return <MonthCalendar month={month} today={today} selectedDate={selectedDate} recordedDates={recordedDates} achievedDates={achievedDates} />;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string; selected?: string }> }) {
  const user = await requireUser();
  const beast=await getBeastSettings(user.id);
  const today = todayInAppTimeZone();
  const params = await searchParams;
  const month = params.month ?? params.selected?.slice(0, 7) ?? today.slice(0, 7);
  if (!isIsoMonth(month) || (params.selected !== undefined && !isIsoDate(params.selected))) notFound();
  const focusDate = params.selected ?? today;
  return <div className="narrow-page calendar-page">
    <NavigationPrefetch routes={[`/day/${focusDate}`, `/day/${previousDay(focusDate)}`, `/day/${nextDay(focusDate)}`]} />
    <Suspense fallback={<MonthCalendar month={month} today={today} selectedDate={params.selected} recordedDates={new Set()} achievedDates={new Set()} />}>
      <CalendarRecords userId={user.id} month={month} today={today} selectedDate={params.selected} beastEnabled={beast.enabled}/>
    </Suspense>
    <p className="calendar-note">未来の日も確認できます。記録の追加・変更は当日まで可能です。</p>
  </div>;
}
