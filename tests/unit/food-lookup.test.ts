import { describe, expect, it } from "vitest";
import examples from "../../examples/foods.json";
import { lookupFoods } from "@/lib/mext/lookup";

describe("offline food lookup", () => {
  it("ranks normalized exact aliases above featured partial matches and scales per 100 g", () => {
    const matches = lookupFoods(examples, "  ﾃﾞﾓ  ", 150);
    expect(matches.map((row) => row.sourceCode)).toEqual(["demo-01", "demo-02"]);
    expect(matches[0]).toMatchObject({
      sourceVersion: "synthetic",
      grams: 150,
      nutrition: { calories: 180, proteinG: 4.5, fatG: 0, carbsG: 40.5 },
    });
  });

  it("excludes incomplete rows before limiting results and preserves measured zero", () => {
    const incomplete = { ...examples[0], fatG: null };
    const result = lookupFoods([...Array(20).fill(incomplete), examples[0]], "DEMO　rice");
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ grams: 100, nutrition: { fatG: 0, calories: 120 } });
  });

  it("supports official names and distinct food states", () => {
    expect(lookupFoods(examples, "調理後")).toHaveLength(2);
    expect(lookupFoods(examples, "unlisted")).toEqual([]);
  });

  it("rejects invalid weights even without a match", () => {
    for (const grams of [-1, 0, 100001, Infinity, NaN]) {
      expect(() => lookupFoods([], "デモ", grams)).toThrow("Weight");
    }
    expect(() => lookupFoods(examples, "　")).toThrow("food name");
  });
});
