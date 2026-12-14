import { readFile } from "node:fs/promises";
import { lookupFoods } from "../src/lib/mext/lookup.ts";
import type { NormalizedMextFood } from "../src/lib/mext/types.ts";

const catalog = new URL("../data/mext/generated/mext-foods-2023.json", import.meta.url);
const foods: NormalizedMextFood[] = JSON.parse(await readFile(catalog, "utf8"));

// Select by code to distinguish cooked rice from other preparations.
const matches = lookupFoods(foods, "ごはん", 150);
const rice = matches.find((food) => food.sourceCode === "01088");
if (!rice) throw new Error("Cooked rice (01088) missing from search results.");

console.log(rice.displayName, rice.grams, "g", rice.nutrition.calories, "kcal");
