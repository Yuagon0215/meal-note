import { describe, expect, it } from "vitest";
import { buildDailySummary } from "@/lib/daily-summary";
import type { MealItemView } from "@/lib/repositories/meals";

function item(overrides: Partial<MealItemView> = {}): MealItemView {
  return { id: "1", mealType: "breakfast", foodName: "白米", quantity: 200, unit: "g", calories: 312, proteinG: 5, fatG: 0.6, carbsG: 74.2, ...overrides };
}

describe("daily summary", () => {
  it("groups every meal type and totals saved meal nutrition", () => {
    const summary = buildDailySummary([
      item(),
      item({ id: "2", mealType: "breakfast", foodName: "卵", quantity: 2, unit: "個", calories: 150, proteinG: 12.4, fatG: 10.2, carbsG: 0.4 }),
      item({ id: "3", mealType: "supplement", foodName: "プロテイン", quantity: 1, unit: "杯", calories: 120, proteinG: 24, fatG: 1, carbsG: 3 }),
    ]);
    expect(summary.groups.breakfast).toHaveLength(2);
    expect(summary.groups.supplement).toHaveLength(1);
    expect(summary.groups.lunch).toEqual([]);
    expect(summary.groups.dinner).toEqual([]);
    expect(summary.groups.other).toEqual([]);
    expect(summary.total.calories).toBe(582);
    expect(summary.total.proteinG).toBeCloseTo(41.4);
    expect(summary.total.fatG).toBeCloseTo(11.8);
    expect(summary.total.carbsG).toBeCloseTo(77.6);
  });

  it("returns a complete zero-value structure for an empty day", () => {
    const summary = buildDailySummary([]);
    expect(Object.values(summary.groups).every((group) => group.length === 0)).toBe(true);
    expect(summary.total).toEqual({ calories: 0, proteinG: 0, fatG: 0, carbsG: 0 });
  });
});
