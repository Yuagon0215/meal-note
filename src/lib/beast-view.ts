import { formatMacro } from "@/lib/nutrition";
import { isIsoDate, nextDay, previousDay } from "@/lib/date";

export type BeastMacroView = {
  current: number;
  target: number;
  ratio: number;
  percentage: number;
  remaining: number;
  over: number;
  complete: boolean;
};

export function beastMacroView(current: number, target: number): BeastMacroView {
  const safeCurrent = Number.isFinite(current) && current >= 0 ? current : 0;
  const safeTarget = Number.isFinite(target) && target > 0 ? target : 0;
  if (!safeTarget) return { current: safeCurrent, target: 0, ratio: 0, percentage: 0, remaining: 0, over: 0, complete: false };
  return {
    current: safeCurrent,
    target: safeTarget,
    ratio: Math.min(safeCurrent / safeTarget, 1),
    percentage: Math.round((safeCurrent / safeTarget) * 100),
    remaining: Math.max(safeTarget - safeCurrent, 0),
    over: Math.max(safeCurrent - safeTarget, 0),
    complete: safeCurrent >= safeTarget,
  };
}

export function beastGapText(prefix: "P" | "F" | "C", current: number, target: number): string {
  const view = beastMacroView(current, target);
  if (!view.target) return `${prefix} 未設定`;
  if (view.remaining > 0) return `${prefix} ${formatMacro(view.remaining)}g`;
  if (view.over > 0) return `${prefix} +${formatMacro(view.over)}g`;
  return `${prefix} 達成`;
}

export function beastFlameTier(days: number): 0 | 1 | 2 | 3 {
  return days >= 30 ? 3 : days >= 7 ? 2 : days >= 1 ? 1 : 0;
}

export function recentBeastDays(today: string, achievedDates: Iterable<string>, end = today) {
  const achieved = new Set(achievedDates);
  const dates: string[] = [];
  let cursor = end;
  for (let index = 0; index < 7 && isIsoDate(cursor); index += 1) {
    dates.unshift(cursor);
    cursor = previousDay(cursor);
  }
  return dates.map((date) => ({
    date,
    day: Number(date.slice(8)),
    weekday: new Intl.DateTimeFormat("ja-JP", { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)),
    achieved: achieved.has(date),
    today: date === today,
  }));
}

export const EARLIEST_BEAST_DATE = "1000-01-01";

function shiftBeastDay(date: string, days: number) {
  const shift = days < 0 ? previousDay : nextDay;
  for (let i = 0; i < Math.abs(days); i += 1) {
    const next = shift(date);
    if (!isIsoDate(next)) break;
    date = next;
  }
  return date;
}

export function beastHistoryWeekEnd(date: string, today: string, requested: unknown) {
  if (
    typeof requested === "string" && isIsoDate(requested) &&
    date <= requested && requested <= today && shiftBeastDay(requested, -6) <= date
  ) return requested;
  return shiftBeastDay(today, -6) <= date ? today : date;
}

export function beastDateHref(date: string, today: string, weekEnd?: string) {
  if (date === today) return "/beast";
  const defaultWeek = beastHistoryWeekEnd(date, today, undefined);
  const selectedWeek = beastHistoryWeekEnd(date, today, weekEnd);
  return `/beast/${date}${selectedWeek !== defaultWeek ? `?week=${selectedWeek}` : ""}`;
}

export function beastWeekLink(date: string, today: string, weekEnd: string, direction: -7 | 7) {
  const shiftedEnd = shiftBeastDay(weekEnd, direction);
  const nextEnd = shiftedEnd > today ? today : shiftedEnd;
  if (nextEnd === weekEnd) return null;
  const shiftedDate = shiftBeastDay(date, direction);
  return beastDateHref(shiftedDate > nextEnd ? nextEnd : shiftedDate, today, nextEnd);
}
