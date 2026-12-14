import { spawnSync } from "node:child_process";
import { expect, it } from "vitest";

function run(...args: string[]) {
  return spawnSync(process.execPath, ["scripts/food.ts", ...args], { encoding: "utf8" });
}

it("outputs machine-readable rice portions from the generated Japanese food table", () => {
  const result = run("ごはん", "150");
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)[0]).toMatchObject({
    sourceCode: "01088", displayName: "白米", foodState: "炊飯後", grams: 150,
    nutrition: { calories: 234, proteinG: 3.75 },
  });
});

it("runs offline on synthetic data and keeps usage errors off stdout", () => {
  const result = run("--sample", "デモ", "12.5");
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)[0]).toMatchObject({ sourceVersion: "synthetic", nutrition: { calories: 15 } });
  const invalid = run("--sample", "デモ", "1kg");
  expect(invalid.status).toBe(1);
  expect(invalid.stdout).toBe("");
  expect(invalid.stderr).toContain("grams");
});

it("distinguishes preparation states at the default weight, including a null state label", () => {
  const result = run("ﾊﾞﾅﾅ");
  expect(result.status, result.stderr).toBe(0);
  const foods = JSON.parse(result.stdout);
  expect(foods).toContainEqual(expect.objectContaining({
    sourceCode: "07107", foodState: "生", grams: 100, nutrition: expect.objectContaining({ calories: 93 }),
  }));
  expect(foods).toContainEqual(expect.objectContaining({
    sourceCode: "07108", foodState: null, grams: 100, nutrition: expect.objectContaining({ calories: 314 }),
  }));
});

it("returns an empty JSON array for a successful lookup with no results", () => {
  const result = run("--sample", "unlisted");
  expect(result.status, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual([]);
});
