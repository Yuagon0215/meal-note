import type { MealItemView } from "@/lib/repositories/meals";
import type { MealType } from "@/types/domain";

export type DailyNutritionTotal = { calories: number; proteinG: number; fatG: number; carbsG: number };

export function buildDailySummary(items: MealItemView[]): { groups: Record<MealType, MealItemView[]>; total: DailyNutritionTotal } {
  const groups: Record<MealType, MealItemView[]> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    supplement: [],
    other: [],
  };
  const total = { calories: 0, proteinG: 0, fatG: 0, carbsG: 0 };
  for (const item of items) {
    groups[item.mealType].push(item);
    total.calories += item.calories;
    total.proteinG += item.proteinG;
    total.fatG += item.fatG;
    total.carbsG += item.carbsG;
  }
  return { groups, total };
}
