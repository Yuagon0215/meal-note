import { APP_TIME_ZONE } from "@/lib/config";

export type CalendarDay = { date: string; day: number; inMonth: boolean };

export function dateInTimeZone(now = new Date(), timeZone = APP_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function todayInAppTimeZone(now = new Date()): string {
  return dateInTimeZone(now, APP_TIME_ZONE);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1000 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isIsoMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) >= 1000;
}

function shiftUtc(value: string, amount: number, unit: "day" | "month"): string {
  const parts = value.split("-").map(Number);
  const [year, month] = parts;
  const day = parts[2] ?? 1;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (unit === "day") date.setUTCDate(date.getUTCDate() + amount);
  else date.setUTCMonth(date.getUTCMonth() + amount, 1);
  return date.toISOString().slice(0, unit === "day" ? 10 : 7);
}

export function previousDay(value: string): string {
  if (!isIsoDate(value)) throw new Error("Invalid ISO date");
  return shiftUtc(value, -1, "day");
}

export function nextDay(value: string): string {
  if (!isIsoDate(value)) throw new Error("Invalid ISO date");
  return shiftUtc(value, 1, "day");
}

export function previousMonth(value: string): string {
  if (!isIsoMonth(value)) throw new Error("Invalid ISO month");
  return shiftUtc(value, -1, "month");
}

export function nextMonth(value: string): string {
  if (!isIsoMonth(value)) throw new Error("Invalid ISO month");
  return shiftUtc(value, 1, "month");
}

export function monthBounds(month: string): { start: string; endExclusive: string } {
  if (!isIsoMonth(month)) throw new Error("Invalid ISO month");
  return { start: `${month}-01`, endExclusive: `${nextMonth(month)}-01` };
}

export function calendarDays(month: string): CalendarDay[] {
  const { start } = monthBounds(month);
  const leading = new Date(`${start}T00:00:00Z`).getUTCDay();
  const gridStart = shiftUtc(start, -leading, "day");
  const lastOfMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const cells = Math.ceil((leading + lastOfMonth) / 7) * 7;
  return Array.from({ length: cells }, (_, index) => {
    const date = shiftUtc(gridStart, index, "day");
    return { date, day: Number(date.slice(8, 10)), inMonth: date.startsWith(month) };
  });
}

export function isFutureDate(value: string, now = new Date()): boolean {
  if (!isIsoDate(value)) throw new Error("Invalid ISO date");
  return value > todayInAppTimeZone(now);
}

export function displayDate(value: string): string {
  if (!isIsoDate(value)) throw new Error("Invalid ISO date");
  const [year, month, day] = value.split("-");
  return `${year}年${Number(month)}月${Number(day)}日`;
}

export function displayMonth(value: string): string {
  if (!isIsoMonth(value)) throw new Error("Invalid ISO month");
  const [year, month] = value.split("-");
  return `${year}年${Number(month)}月`;
}
