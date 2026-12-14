export type NutritionBasis = {
  basisQuantity: number;
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
};

export type NutritionResult = {
  calories: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
};

function assertFiniteNonNegative(value: number, name: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a finite non-negative number`);
}

export function calculateNutrition(basis: NutritionBasis, quantity: number): NutritionResult {
  assertFiniteNonNegative(quantity, "quantity");
  if (!Number.isFinite(basis.basisQuantity) || basis.basisQuantity <= 0) throw new Error("basisQuantity must be positive");
  for (const [key, value] of Object.entries(basis)) if (key !== "basisQuantity") assertFiniteNonNegative(value, key);
  const factor = quantity / basis.basisQuantity;
  return {
    calories: basis.calories * factor,
    proteinG: basis.proteinG * factor,
    fatG: basis.fatG * factor,
    carbsG: basis.carbsG * factor,
  };
}

export function roundMacro(value: number): number { return Math.round(value * 10) / 10; }
export function roundCalories(value: number): number { return Math.round(value); }
export function formatMacro(value: number): string { return roundMacro(value).toFixed(1).replace(/\.0$/, ""); }
