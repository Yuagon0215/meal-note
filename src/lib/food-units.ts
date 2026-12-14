import type { CompleteFood } from "@/types/domain";

export const FOOD_UNITS = ["g", "個", "本", "杯", "パック", "枚", "食"] as const;
export type FoodUnit = (typeof FOOD_UNITS)[number];

export function isFoodUnit(value: string): value is FoodUnit {
  return (FOOD_UNITS as readonly string[]).includes(value);
}

export function availableUnits(food: Pick<CompleteFood, "basisUnit" | "defaultUnit" | "gramsPerUnit">): string[] {
  if (food.basisUnit !== "g") return [food.basisUnit];
  const units = ["g"];
  if (food.gramsPerUnit && food.defaultUnit !== "g" && isFoodUnit(food.defaultUnit)) units.push(food.defaultUnit);
  return units;
}

export function defaultAvailableUnit(food: Pick<CompleteFood, "basisUnit" | "defaultUnit" | "gramsPerUnit">): string {
  const units = availableUnits(food);
  return units.includes(food.defaultUnit) ? food.defaultUnit : units[0];
}
