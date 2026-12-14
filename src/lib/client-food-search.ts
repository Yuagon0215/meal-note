import { normalizeFoodSearch } from "./search-normalization.ts";
import type { FoodSearchIndexEntry } from "@/types/domain";

type SearchableFood = Pick<FoodSearchIndexEntry,
  "displayName" | "normalizedDisplayName" | "normalizedOfficialName" | "normalizedAliases"
  | "isFeatured" | "ownerUserId" | "searchPriority"
>;

function rank(food: SearchableFood, query: string): number {
  if (food.normalizedDisplayName === query) return 0;
  if (food.normalizedAliases.includes(query)) return 1;
  if (food.isFeatured) return 2;
  if (food.normalizedDisplayName.startsWith(query)) return 3;
  if (food.normalizedAliases.some((alias) => alias.startsWith(query))) return 4;
  if (food.normalizedDisplayName.includes(query)) return 5;
  if (food.normalizedOfficialName?.includes(query)) return 6;
  return 7;
}

export function searchFoodIndex<T extends SearchableFood>(index: readonly T[], value: string, limit = 20) {
  const query = normalizeFoodSearch(value);
  if (!query) return [];
  return index
    .filter((food) => food.normalizedDisplayName.includes(query)
      || Boolean(food.normalizedOfficialName?.includes(query))
      || food.normalizedAliases.some((alias) => alias.includes(query)))
    .sort((left, right) => rank(left, query) - rank(right, query)
      || Number(right.ownerUserId !== null) - Number(left.ownerUserId !== null)
      || right.searchPriority - left.searchPriority
      || left.displayName.localeCompare(right.displayName, "ja"))
    .slice(0, limit)
    .map((food) => ({ ...food, suggestionGroup:"search" as const }));
}
