export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "supplement", "other"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type Food = {
  id: string;
  ownerUserId: string | null;
  sourceFoodId: string | null;
  sourceType: string;
  sourceCode: string | null;
  sourceVersion: string | null;
  officialName: string | null;
  displayName: string;
  category: string | null;
  foodState: string | null;
  basisQuantity: number;
  basisUnit: string;
  defaultUnit: string;
  gramsPerUnit: number | null;
  calories: number | null;
  proteinG: number | null;
  fatG: number | null;
  carbsG: number | null;
  isFeatured: boolean;
};

export type CompleteFood = Food & { calories:number; proteinG:number; fatG:number; carbsG:number };

export type FrequentAmount = { quantity: number; unit: string };
export type FoodSuggestionGroup = "favorite" | "recent" | "featured" | "search";
export type FoodSuggestion = CompleteFood & {
  isFavorite: boolean;
  suggestionGroup: FoodSuggestionGroup;
  frequentAmounts: FrequentAmount[];
};

export type FoodSearchIndexEntry = FoodSuggestion & {
  normalizedDisplayName: string;
  normalizedOfficialName: string | null;
  normalizedAliases: string[];
  searchPriority: number;
};

export function hasCompleteNutrition(food: Food): food is CompleteFood {
  return food.calories !== null && food.proteinG !== null && food.fatG !== null && food.carbsG !== null;
}
