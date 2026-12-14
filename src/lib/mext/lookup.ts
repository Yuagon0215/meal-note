import { searchFoodIndex } from "../client-food-search.ts";
import { calculateNutrition } from "../nutrition.ts";
import { normalizeFoodSearch } from "../search-normalization.ts";
import type { NormalizedMextFood } from "./types.ts";

type FoodRow = Pick<NormalizedMextFood,
  "sourceCode" | "sourceVersion" | "displayName" | "officialName" | "foodState" | "aliases"
  | "isFeatured" | "searchPriority" | "calories" | "proteinG" | "fatG" | "carbsG"
>;

/** Match the app's loggable foods. Missing or trace nutrients must never become zero. */
export function lookupFoods(rows: readonly FoodRow[], query: string, grams = 100) {
  if (!query.trim()) throw new Error("Enter a food name or alias.");
  if (!Number.isFinite(grams) || grams <= 0 || grams > 100_000) {
    throw new Error("Weight must be greater than 0 and at most 100000 grams.");
  }

  const index = rows.flatMap((row) => {
    const { calories, proteinG, fatG, carbsG } = row;
    if (calories === null || proteinG === null || fatG === null || carbsG === null) return [];
    return [{
      ...row,
      ownerUserId: null,
      normalizedDisplayName: normalizeFoodSearch(row.displayName),
      normalizedOfficialName: normalizeFoodSearch(row.officialName),
      normalizedAliases: row.aliases.map(normalizeFoodSearch),
      basis: { basisQuantity: 100, calories, proteinG, fatG, carbsG },
    }];
  });

  return searchFoodIndex(index, query).map((food) => ({
    sourceCode: food.sourceCode,
    sourceVersion: food.sourceVersion,
    displayName: food.displayName,
    officialName: food.officialName,
    foodState: food.foodState,
    grams,
    nutrition: calculateNutrition(food.basis, grams),
  }));
}
