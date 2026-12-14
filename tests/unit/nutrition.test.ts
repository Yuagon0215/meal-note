import { describe, expect, it } from "vitest";
import { calculateNutrition, formatMacro, roundCalories } from "@/lib/nutrition";
describe("nutrition", () => {
  const basis = { basisQuantity:100, calories:100, proteinG:10, fatG:5, carbsG:20 };
  it("scales each stored value independently", () => expect(calculateNutrition(basis, 200)).toEqual({ calories:200, proteinG:20, fatG:10, carbsG:40 }));
  it("supports 300g without deriving calories from PFC", () => expect(calculateNutrition(basis, 300).calories).toBe(300));
  it("applies display-only rounding", () => { expect(roundCalories(100.5)).toBe(101); expect(formatMacro(10)).toBe("10"); expect(formatMacro(10.26)).toBe("10.3"); });
  it("rejects invalid quantities", () => { expect(() => calculateNutrition(basis, -1)).toThrow(); expect(() => calculateNutrition(basis, Number.NaN)).toThrow(); expect(() => calculateNutrition(basis, Infinity)).toThrow(); });
});
