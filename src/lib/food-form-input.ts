import { isFoodUnit, type FoodUnit } from "@/lib/food-units";

export function defaultBasisQuantityForUnit(unit: FoodUnit): string {
  return unit === "g" ? "100" : "1";
}

export function basisQuantityAfterUnitChange(current: string, nextUnit: FoodUnit, options: { dirty: boolean; isNew: boolean }): string {
  return options.isNew && !options.dirty ? defaultBasisQuantityForUnit(nextUnit) : current;
}

export function normalizeFoodFormInput(input: Record<string, unknown>): Record<string, unknown> {
  const basisUnit = input.basisUnit;
  if (typeof basisUnit !== "string" || basisUnit === "g" || !isFoodUnit(basisUnit)) return input;
  return { ...input, defaultUnit:basisUnit, gramsPerUnit:"" };
}
