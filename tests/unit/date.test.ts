import { describe, expect, it } from "vitest";
import {
  calendarDays, dateInTimeZone, isFutureDate, isIsoDate, isIsoMonth,
  monthBounds, nextDay, nextMonth, previousDay, previousMonth,
} from "@/lib/date";
import { dateKeyInTimeZone, shouldAdvanceTodayContext, shouldRefreshTodayDashboard } from "@/lib/daily-rollover";
import manifest from "@/app/manifest";

describe("calendar date utilities", () => {
  it("uses a stable standalone launch URL", () => {
    expect(manifest()).toMatchObject({
      name: "Meal Note",
      short_name: "Meal Note",
      start_url: "/launch",
      scope: "/",
      display: "standalone",
    });
  });

  it("accepts real ISO dates and rejects malformed or impossible values", () => {
    expect(isIsoDate("2026-09-09")).toBe(true);
    expect(isIsoDate("2024-02-29")).toBe(true);
    for (const value of ["2026-2-01", "2026-02-31", "2025-02-29", "2026-13-01", "NaN", "", "0000-01-01"]) {
      expect(isIsoDate(value)).toBe(false);
    }
    expect(isIsoMonth("2026-09")).toBe(true);
    expect(isIsoMonth("2026-13")).toBe(false);
  });

  it("moves across day, month and year boundaries", () => {
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
    expect(nextDay("2024-02-28")).toBe("2024-02-29");
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(nextMonth("2026-12")).toBe("2027-01");
    expect(monthBounds("2026-09")).toEqual({ start: "2026-09-01", endExclusive: "2026-10-01" });
  });

  it("uses the configured timezone model without UTC date drift", () => {
    const instant = new Date("2026-09-08T15:30:00.000Z");
    expect(dateInTimeZone(instant, "Asia/Tokyo")).toBe("2026-09-09");
    expect(dateInTimeZone(instant, "UTC")).toBe("2026-09-08");
    expect(isFutureDate("2026-09-10", instant)).toBe(true);
    expect(isFutureDate("2026-09-09", instant)).toBe(false);
  });

  it("advances only a today-context daily screen after a date rollover", () => {
    const beforeMidnight = new Date("2026-09-13T14:59:59.000Z");
    const afterMidnight = new Date("2026-09-13T15:00:00.000Z");
    expect(dateKeyInTimeZone(beforeMidnight, "Asia/Tokyo")).toBe("2026-09-13");
    expect(dateKeyInTimeZone(afterMidnight, "Asia/Tokyo")).toBe("2026-09-14");
    expect(shouldAdvanceTodayContext({ routeDate:"2026-09-13", todayAtRender:"2026-09-13", currentToday:"2026-09-14", explicitTodayContext:false, standaloneLaunch:false })).toBe(true);
    expect(shouldAdvanceTodayContext({ routeDate:"2026-09-13", todayAtRender:"2026-09-14", currentToday:"2026-09-14", explicitTodayContext:true, standaloneLaunch:false })).toBe(true);
    expect(shouldAdvanceTodayContext({ routeDate:"2026-09-13", todayAtRender:"2026-09-14", currentToday:"2026-09-14", explicitTodayContext:false, standaloneLaunch:true })).toBe(true);
    expect(shouldAdvanceTodayContext({ routeDate:"2026-09-10", todayAtRender:"2026-09-14", currentToday:"2026-09-15", explicitTodayContext:false, standaloneLaunch:false })).toBe(false);
    expect(shouldRefreshTodayDashboard("2026-09-13","2026-09-14")).toBe(true);
    expect(shouldRefreshTodayDashboard("2026-09-14","2026-09-14")).toBe(false);
  });

  it("builds a complete Sunday-first month grid", () => {
    const days = calendarDays("2026-09");
    expect(days).toHaveLength(35);
    expect(days[0]).toEqual({ date: "2026-08-30", day: 30, inMonth: false });
    expect(days.at(-1)).toEqual({ date: "2026-10-03", day: 3, inMonth: false });
    expect(days.filter((day) => day.inMonth)).toHaveLength(30);
  });
});
