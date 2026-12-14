import type { FoodSnapshotV1 } from "@/types/food-snapshot";
import type { CompleteFood } from "@/types/domain";
import { calculateNutrition } from "@/lib/nutrition";

export function snapshotFood(food: CompleteFood): FoodSnapshotV1 {
  return {
    schemaVersion: 1,
    foodName: food.displayName,
    sourceType: food.sourceType,
    sourceCode: food.sourceCode,
    sourceVersion: food.sourceVersion,
    basisQuantity: food.basisQuantity,
    basisUnit: food.basisUnit,
    defaultUnit: food.defaultUnit,
    gramsPerUnit: food.gramsPerUnit,
    calories: food.calories,
    proteinG: food.proteinG,
    fatG: food.fatG,
    carbsG: food.carbsG,
  };
}

export function nutritionFromSnapshot(snapshot: FoodSnapshotV1, quantity: number, unit: string) {
  let basisComparableQuantity = quantity;
  let weightG: number | null = null;
  if (unit === "g") weightG = quantity;
  else if (unit === snapshot.defaultUnit && snapshot.gramsPerUnit) weightG = quantity * snapshot.gramsPerUnit;
  if (snapshot.basisUnit === "g") {
    if (weightG === null) throw new Error("この単位はグラムへ換算できません");
    basisComparableQuantity = weightG;
  } else if (unit !== snapshot.basisUnit) {
    throw new Error("基準単位と異なる単位は換算できません");
  }
  return {
    nutrition: calculateNutrition({
      basisQuantity: snapshot.basisQuantity,
      calories: snapshot.calories,
      proteinG: snapshot.proteinG,
      fatG: snapshot.fatG,
      carbsG: snapshot.carbsG,
    }, basisComparableQuantity),
    weightG,
  };
}
