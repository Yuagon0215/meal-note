import { describe, expect, it } from "vitest";
import { nutritionFromSnapshot } from "@/lib/meal-snapshot";
import type { FoodSnapshotV1 } from "@/types/food-snapshot";
describe("historical snapshot", () => {
  const snapshot: FoodSnapshotV1 = { schemaVersion:1, foodName:"テスト食品A", sourceType:"USER", sourceCode:null, sourceVersion:null, basisQuantity:100, basisUnit:"g", defaultUnit:"g", gramsPerUnit:null, calories:100, proteinG:10, fatG:5, carbsG:20 };
  it("recalculates from captured values", () => expect(nutritionFromSnapshot(snapshot, 300, "g").nutrition).toEqual({ calories:300, proteinG:30, fatG:15, carbsG:60 }));
  it("converts supported units to grams", () => expect(nutritionFromSnapshot({ ...snapshot, defaultUnit:"個", gramsPerUnit:50 }, 2, "個").weightG).toBe(100));
});
