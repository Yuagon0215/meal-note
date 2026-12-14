import { describe, expect, it } from "vitest";
import { searchFoodIndex } from "@/lib/client-food-search";
import { availableUnits, defaultAvailableUnit } from "@/lib/food-units";
import { foodSchema, inlineFoodMealSchema, mealItemSchema } from "@/lib/schemas";
import { nutritionFromSnapshot } from "@/lib/meal-snapshot";
import { numericValueAfterBlur, numericValueAfterFocus } from "@/lib/numeric-input";
import { basisQuantityAfterUnitChange, defaultBasisQuantityForUnit, normalizeFoodFormInput } from "@/lib/food-form-input";
import { scrollOffsetForAnchor } from "@/lib/scroll-anchor";
import type { FoodSearchIndexEntry } from "@/types/domain";

function food(overrides: Partial<FoodSearchIndexEntry> = {}): FoodSearchIndexEntry {
  return {
    id:"1", ownerUserId:null, sourceFoodId:null, sourceType:"MEXT", sourceCode:"1", sourceVersion:"2023",
    officialName:"鶏卵 全卵 生", displayName:"卵", category:null, foodState:null, basisQuantity:100, basisUnit:"g",
    defaultUnit:"g", gramsPerUnit:null, calories:142, proteinG:12.2, fatG:10.2, carbsG:.4, isFeatured:true,
    isFavorite:false, suggestionGroup:"search", frequentAmounts:[], normalizedDisplayName:"卵",
    normalizedOfficialName:"鶏卵 全卵 生", normalizedAliases:["たまご"], searchPriority:100, ...overrides,
  };
}

describe("client food search", () => {
  it("finds display names, official names and aliases with server-compatible ranking", () => {
    const rice = food({ id:"2", displayName:"白米", normalizedDisplayName:"白米", normalizedAliases:["ごはん"], isFeatured:false });
    expect(searchFoodIndex([rice, food()], "卵")[0].displayName).toBe("卵");
    expect(searchFoodIndex([rice, food()], "たまご")[0].displayName).toBe("卵");
    expect(searchFoodIndex([rice, food()], "鶏卵")[0].displayName).toBe("卵");
  });

  it("does not expose units without a valid conversion", () => {
    expect(availableUnits(food())).toEqual(["g"]);
    const customized = food({ defaultUnit:"個", gramsPerUnit:50 });
    expect(availableUnits(customized)).toEqual(["g", "個"]);
    expect(defaultAvailableUnit(customized)).toBe("個");
  });

  it("validates user-specific conversion input and supported meal units", () => {
    const base = { creationRequestId:crypto.randomUUID(), displayName:"卵", basisQuantity:100, basisUnit:"g", defaultUnit:"個", calories:100, proteinG:10, fatG:5, carbsG:20 };
    expect(foodSchema.safeParse({ ...base, gramsPerUnit:"" }).success).toBe(false);
    expect(foodSchema.safeParse({ ...base, gramsPerUnit:50 }).success).toBe(true);
    expect(mealItemSchema.safeParse({ creationRequestId:crypto.randomUUID(), eatenOn:"2026-09-12", mealType:"breakfast", foodId:crypto.randomUUID(), quantity:2, unit:"ml" }).success).toBe(false);
  });

  it.each([
    ["プロテイン", 30, "g", "g"],
    ["卵（自分用）", 1, "個", "個"],
    ["プロテインバー", 1, "本", "本"],
  ])("accepts a custom food based on its own unit: %s", (displayName, basisQuantity, basisUnit, defaultUnit) => {
    expect(foodSchema.safeParse({ creationRequestId:crypto.randomUUID(), displayName, basisQuantity, basisUnit, defaultUnit,
      gramsPerUnit:"", calories:100, proteinG:10, fatG:5, carbsG:2 }).success).toBe(true);
  });

  it("requires grams only for a gram-based food entered with another unit", () => {
    const base = { creationRequestId:crypto.randomUUID(), displayName:"卵", basisQuantity:100, basisUnit:"g", defaultUnit:"個",
      calories:70, proteinG:6, fatG:5, carbsG:.2 };
    expect(foodSchema.safeParse({ ...base, gramsPerUnit:"" }).success).toBe(false);
    expect(foodSchema.safeParse({ ...base, gramsPerUnit:50 }).success).toBe(true);
    expect(foodSchema.safeParse({ ...base, basisUnit:"個", defaultUnit:"g", gramsPerUnit:"" }).success).toBe(false);
    expect(foodSchema.safeParse({ ...base, basisUnit:"個", defaultUnit:"個", gramsPerUnit:50 }).success).toBe(false);
  });

  it("normalizes a pre-hydration non-gram form submission on the server", () => {
    const raw = { creationRequestId:crypto.randomUUID(), displayName:"バー", basisQuantity:1, basisUnit:"本", defaultUnit:"g",
      gramsPerUnit:"50", calories:200, proteinG:20, fatG:7, carbsG:15 };
    const normalized = normalizeFoodFormInput(raw);
    expect(normalized).toMatchObject({ basisUnit:"本", defaultUnit:"本", gramsPerUnit:"" });
    expect(foodSchema.safeParse(normalized).success).toBe(true);
  });

  it("uses unit-aware basis defaults until a new-food amount becomes dirty", () => {
    expect(defaultBasisQuantityForUnit("g")).toBe("100");
    for (const unit of ["個", "本", "杯", "パック", "枚", "食"] as const) expect(defaultBasisQuantityForUnit(unit)).toBe("1");
    expect(basisQuantityAfterUnitChange("100", "個", { dirty:false, isNew:true })).toBe("1");
    expect(basisQuantityAfterUnitChange("1", "g", { dirty:false, isNew:true })).toBe("100");
    expect(basisQuantityAfterUnitChange("2", "g", { dirty:true, isNew:true })).toBe("2");
    expect(basisQuantityAfterUnitChange("250", "個", { dirty:true, isNew:true })).toBe("250");
    expect(basisQuantityAfterUnitChange("30", "本", { dirty:false, isNew:false })).toBe("30");
  });

  it("restores a meal card using only its visual delta", () => {
    expect(scrollOffsetForAnchor(-832.25, -601.5)).toBe(230.75);
    expect(scrollOffsetForAnchor(100, 100)).toBe(0);
  });

  it("calculates count-based and converted nutrition proportionally", () => {
    const countSnapshot = { schemaVersion:1 as const, foodName:"卵", sourceType:"USER", sourceCode:null, sourceVersion:null,
      basisQuantity:1, basisUnit:"個", defaultUnit:"個", gramsPerUnit:null, calories:70, proteinG:6, fatG:5, carbsG:.2 };
    expect(nutritionFromSnapshot(countSnapshot, 2, "個").nutrition).toEqual({ calories:140, proteinG:12, fatG:10, carbsG:.4 });
    const gramSnapshot = { ...countSnapshot, basisQuantity:100, basisUnit:"g", defaultUnit:"個", gramsPerUnit:50 };
    expect(nutritionFromSnapshot(gramSnapshot, 2, "個")).toMatchObject({ weightG:100, nutrition:{ calories:70, proteinG:6, fatG:5, carbsG:.2 } });
  });

  it("replaces only an exact initial zero while preserving valid zero nutrition", () => {
    expect(numericValueAfterFocus("0")).toBe("");
    expect(`${numericValueAfterFocus("0")}100`).toBe("100");
    expect(numericValueAfterFocus("142")).toBe("142");
    expect(numericValueAfterBlur("")).toBe("0");
    expect(foodSchema.safeParse({ creationRequestId:crypto.randomUUID(), displayName:"ゼロ食品", basisQuantity:1,
      basisUnit:"食", defaultUnit:"食", calories:0, proteinG:0, fatG:0, carbsG:0 }).success).toBe(true);
  });

  it.each(["個","本","杯","パック","枚","食"] as const)("accepts inline creation and meal add using %s",(unit)=>{
    expect(inlineFoodMealSchema.safeParse({creationRequestId:crypto.randomUUID(),displayName:`1${unit}食品`,basisQuantity:1,
      basisUnit:unit,defaultUnit:unit,gramsPerUnit:"",calories:200,proteinG:20,fatG:7,carbsG:15,
      eatenOn:"2026-09-20",mealType:"lunch",mealQuantity:1,mealUnit:unit}).success).toBe(true);
  });

  it("keeps food basis and eaten quantity separate for inline creation",()=>{
    const parsed=inlineFoodMealSchema.parse({creationRequestId:crypto.randomUUID(),displayName:"150g検証",basisQuantity:100,
      basisUnit:"g",defaultUnit:"g",gramsPerUnit:"",calories:250,proteinG:20,fatG:10,carbsG:30,
      eatenOn:"2026-09-20",mealType:"dinner",mealQuantity:150,mealUnit:"g"});
    const snapshot={schemaVersion:1 as const,foodName:parsed.displayName,sourceType:"USER",sourceCode:null,sourceVersion:null,
      basisQuantity:parsed.basisQuantity,basisUnit:parsed.basisUnit,defaultUnit:parsed.defaultUnit,gramsPerUnit:null,
      calories:parsed.calories,proteinG:parsed.proteinG,fatG:parsed.fatG,carbsG:parsed.carbsG};
    expect(nutritionFromSnapshot(snapshot,parsed.mealQuantity,parsed.mealUnit).nutrition).toEqual({calories:375,proteinG:30,fatG:15,carbsG:45});
  });
});
