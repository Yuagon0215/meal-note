import { describe, expect, it } from "vitest";
import { beastDateHref, beastFlameTier, beastGapText, beastHistoryWeekEnd, beastMacroView, beastWeekLink, recentBeastDays } from "@/lib/beast-view";
import { beastPfcMask, beastPfcStatus, shouldCelebratePfcTransition } from "@/lib/beast-pfc-status";

describe("beast dashboard view model", () => {
  it("caps the ring while preserving actual overage", () => {
    expect(beastMacroView(999, 100)).toMatchObject({ ratio: 1, percentage: 999, remaining: 0, over: 899, complete: true });
    expect(beastGapText("P", 999, 100)).toBe("P +899g");
  });

  it("shows remaining, exact completion, and invalid targets safely", () => {
    expect(beastGapText("F", 46, 60)).toBe("F 14g");
    expect(beastGapText("C", 500, 500)).toBe("C 達成");
    expect(beastMacroView(10, 0)).toMatchObject({ ratio: 0, percentage: 0, complete: false });
  });

  it("maps flame growth to the approved four display tiers", () => {
    expect([0, 1, 6, 7, 29, 30].map(beastFlameTier)).toEqual([0, 1, 1, 2, 2, 3]);
  });

  it("represents all eight independent PFC completion states", () => {
    const statuses = Array.from({ length: 8 }, (_, mask) => beastPfcStatus({
      protein: mask & 4 ? 10 : 9,
      proteinTarget: 10,
      fat: mask & 2 ? 10 : 9,
      fatTarget: 10,
      carbs: mask & 1 ? 10 : 9,
      carbsTarget: 10,
    }));
    expect(statuses.map(({ protein, fat, carbs }) => [protein, fat, carbs])).toEqual([
      [false, false, false], [false, false, true], [false, true, false], [false, true, true],
      [true, false, false], [true, false, true], [true, true, false], [true, true, true],
    ]);
    expect(statuses[5].label).toBe("今日のPFC達成状況：Protein達成、Fat未達成、Carbs達成");
  });

  it("never marks a nutrient complete when its target is invalid", () => {
    expect(beastPfcStatus({ protein: 100, proteinTarget: 0, fat: 100, fatTarget: Number.NaN, carbs: 100, carbsTarget: -1 }))
      .toMatchObject({ protein: false, fat: false, carbs: false });
  });

  it("only celebrates a real transition into full completion", () => {
    expect(beastPfcMask({ protein: true, fat: false, carbs: true })).toBe("101");
    expect(shouldCelebratePfcTransition("110", "111")).toBe(true);
    expect(shouldCelebratePfcTransition(null, "111")).toBe(false);
    expect(shouldCelebratePfcTransition("111", "111")).toBe(false);
    expect(shouldCelebratePfcTransition("111", "110")).toBe(false);
  });

  it("builds a real seven-day weekday history without treating today as achieved", () => {
    const days = recentBeastDays("2026-11-19", ["2026-11-13", "2026-11-18"]);
    expect(days).toHaveLength(7);
    expect(days[0]).toMatchObject({ date: "2026-11-13", weekday: "金", achieved: true, today: false });
    expect(days[6]).toMatchObject({ date: "2026-11-19", weekday: "木", achieved: false, today: true });
  });

  it("preserves a valid selected week and disregards invalid, duplicate, unrelated, and future ends", () => {
    const today = "2026-11-22";
    const selected = "2026-11-12";
    expect(beastHistoryWeekEnd(selected, today, "2026-11-17")).toBe("2026-11-17");
    for (const end of ["2026-02-31", "2026-11-19", "2026-11-23", ["2026-11-17", "2026-11-18"], undefined]) {
      expect(beastHistoryWeekEnd(selected, today, end)).toBe(selected);
    }
    expect(beastDateHref(selected, today, "2026-11-17")).toBe("/beast/2026-11-12?week=2026-11-17");
    expect(beastDateHref(today, today)).toBe("/beast");
  });

  it("pages across calendar months and leap days with the selected date preserved", () => {
    expect(beastWeekLink("2024-03-02", "2024-04-01", "2024-03-06", -7))
      .toBe("/beast/2024-02-24?week=2024-02-28");
    const days = recentBeastDays("2024-04-01", ["2024-02-29"], "2024-03-03");
    expect(days.map(day => day.date)).toContain("2024-02-29");
    expect(days.some(day => day.today)).toBe(false);
  });

  it("limits navigation to supported dates and returns to today's canonical URL", () => {
    const today = "2026-11-22";
    expect(beastWeekLink("2026-11-19", today, "2026-11-19", 7)).toBe("/beast");
    expect(beastWeekLink(today, today, today, 7)).toBeNull();
    expect(recentBeastDays(today, [], "1000-01-01").map(day => day.date)).toEqual(["1000-01-01"]);
    expect(beastWeekLink("1000-01-01", today, "1000-01-01", -7)).toBeNull();
  });
});
