import { FEATURED_BY_CODE, FEATURED_FOODS } from "./featured.ts";
import { normalizeFoodSearch } from "../search-normalization.ts";
import type { ImportQualityReport, NormalizedMextFood, NutrientKey, NutrientMarker, ParsedNutrient } from "./types.ts";

export type SpreadsheetCell = string | number | boolean | Date | null | undefined;
export type SpreadsheetRow = SpreadsheetCell[];

export const MEXT_SOURCE_VERSION = "八訂増補2023年（2026-03-27正誤反映）";
export const MEXT_SHEET_NAME = "表全体";
export const HEADER_ROW_INDEX = 11;
export const DATA_ROW_INDEX = 12;

export const SOURCE_COLUMNS = {
  category: { index: 0, identifier: "食 品 群" },
  sourceCode: { index: 1, identifier: "食 品品番号" },
  officialName: { index: 3, identifier: "食品名" },
  calories: { index: 6, identifier: "ENERC_KCAL" },
  proteinG: { index: 9, identifier: "PROT-" },
  fatG: { index: 12, identifier: "FAT-" },
  carbsG: { index: 20, identifier: "CHOCDF-" },
} as const;

const FOOD_GROUPS: Record<string, string> = {
  "01":"穀類", "02":"いも及びでん粉類", "03":"砂糖及び甘味類", "04":"豆類", "05":"種実類", "06":"野菜類",
  "07":"果実類", "08":"きのこ類", "09":"藻類", "10":"魚介類", "11":"肉類", "12":"卵類", "13":"乳類",
  "14":"油脂類", "15":"菓子類", "16":"し好飲料類", "17":"調味料及び香辛料類", "18":"調理済み流通食品類",
};

type Correction = { sourceCode: string; nutrient?: NutrientKey; wrong: string; correct: string; item: string };

function text(value: SpreadsheetCell): string {
  return value == null ? "" : String(value).trim();
}

function compact(value: SpreadsheetCell): string {
  return text(value).normalize("NFKC").replace(/\s+/g, "");
}

function correctionNutrient(item: string): NutrientKey | undefined {
  const normalized = item.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (normalized === "エネルギー kcal") return "calories";
  if (normalized === "たんぱく質") return "proteinG";
  if (normalized === "脂質") return "fatG";
  if (normalized === "炭水化物") return "carbsG";
}

export function parseCorrections(sheets: Array<{ sheet: string; data: SpreadsheetRow[] }>): Correction[] {
  const corrections: Correction[] = [];
  for (const { sheet, data } of sheets) {
    if (sheet !== "本表第2章") continue;
    for (const row of data.slice(4)) {
      const sourceCode = text(row[2]).padStart(5, "0");
      const item = text(row[5]);
      const wrong = text(row[6]);
      const correct = text(row[7]);
      if (!/^\d{5}$/.test(sourceCode) || !item || !correct) continue;
      const nutrient = correctionNutrient(item);
      if (nutrient || item === "食品名") corrections.push({ sourceCode, nutrient, wrong, correct, item });
    }
  }
  return corrections;
}

export function parseNutrient(value: SpreadsheetCell): ParsedNutrient {
  const raw = text(value);
  if (raw === "") return { value: null, raw, marker: "missing" };
  if (raw === "Tr") return { value: null, raw, marker: "trace" };
  if (raw === "(Tr)") return { value: null, raw, marker: "estimated_trace" };
  if (["-", "－", "―"].includes(raw)) return { value: null, raw, marker: "unmeasured" };
  const estimated = raw.match(/^\((-?\d+(?:\.\d+)?)\)$/);
  if (estimated) return { value: Number(estimated[1]), raw, marker: "estimated" };
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return { value: Number(raw), raw, marker: "numeric" };
  throw new Error(`Unsupported MEXT nutrient value: ${JSON.stringify(raw)}`);
}

export function assertExpectedHeaders(rows: SpreadsheetRow[]): void {
  const header = rows[HEADER_ROW_INDEX];
  if (!header) throw new Error(`Expected MEXT header row ${HEADER_ROW_INDEX + 1} is missing`);
  for (const column of [SOURCE_COLUMNS.calories, SOURCE_COLUMNS.proteinG, SOURCE_COLUMNS.fatG, SOURCE_COLUMNS.carbsG]) {
    if (compact(header[column.index]) !== compact(column.identifier)) {
      throw new Error(`Required MEXT column ${column.identifier} is missing at column ${column.index + 1}`);
    }
  }
  if (compact(rows[2]?.[SOURCE_COLUMNS.officialName.index]) !== compact(SOURCE_COLUMNS.officialName.identifier)) {
    throw new Error("Required MEXT food-name column is missing at column 4");
  }
}

function displayOfficialName(officialName: string): string {
  return officialName.trim().replace(/[\s\u3000]+/g, " ");
}

export function normalizeMextRows(rows: SpreadsheetRow[], corrections: Correction[]): { foods: NormalizedMextFood[]; report: ImportQualityReport } {
  assertExpectedHeaders(rows);
  const correctionMap = new Map<string, Correction[]>();
  for (const correction of corrections) {
    const list = correctionMap.get(correction.sourceCode) ?? [];
    list.push(correction);
    correctionMap.set(correction.sourceCode, list);
  }
  const foods: NormalizedMextFood[] = [];
  const duplicateSourceCodes: string[] = [];
  const validationErrors: string[] = [];
  const seen = new Set<string>();
  const markerCounts: Record<NutrientMarker, number> = { numeric:0, estimated:0, trace:0, estimated_trace:0, unmeasured:0, missing:0 };
  const nullCounts: Record<NutrientKey, number> = { calories:0, proteinG:0, fatG:0, carbsG:0 };
  let sourceRows = 0;
  let skippedRows = 0;
  let rowsWithSpecialValues = 0;
  let rowsWithNullNutrition = 0;
  let correctionApplications = 0;

  for (const [offset, row] of rows.slice(DATA_ROW_INDEX).entries()) {
    const sourceCode = text(row[SOURCE_COLUMNS.sourceCode.index]).padStart(5, "0");
    if (!sourceCode || sourceCode === "00000") continue;
    sourceRows++;
    if (!/^\d{5}$/.test(sourceCode)) {
      validationErrors.push(`row ${DATA_ROW_INDEX + offset + 1}: invalid food code ${sourceCode}`);
      skippedRows++;
      continue;
    }
    if (seen.has(sourceCode)) {
      duplicateSourceCodes.push(sourceCode);
      skippedRows++;
      continue;
    }
    seen.add(sourceCode);
    const categoryCode = text(row[SOURCE_COLUMNS.category.index]).padStart(2, "0");
    let officialName = String(row[SOURCE_COLUMNS.officialName.index] ?? "");
    if (!officialName.trim() || !FOOD_GROUPS[categoryCode]) {
      validationErrors.push(`row ${DATA_ROW_INDEX + offset + 1}: missing name or unknown category ${categoryCode}`);
      skippedRows++;
      continue;
    }

    const raw: Record<NutrientKey, SpreadsheetCell> = {
      calories: row[SOURCE_COLUMNS.calories.index], proteinG: row[SOURCE_COLUMNS.proteinG.index],
      fatG: row[SOURCE_COLUMNS.fatG.index], carbsG: row[SOURCE_COLUMNS.carbsG.index],
    };
    const applied: string[] = [];
    let correctionMismatch = false;
    for (const correction of correctionMap.get(sourceCode) ?? []) {
      if (correction.nutrient) {
        const current = text(raw[correction.nutrient]);
        if (current !== correction.wrong && current !== correction.correct) {
          validationErrors.push(`row ${DATA_ROW_INDEX + offset + 1} (${sourceCode}): correction source value mismatch for ${correction.item}`);
          correctionMismatch = true;
          continue;
        }
        raw[correction.nutrient] = correction.correct;
      }
      else if (correction.item === "食品名" && officialName.includes(correction.wrong)) officialName = officialName.replace(correction.wrong, correction.correct);
      else if (correction.item === "食品名" && officialName.includes(correction.correct)) { /* already corrected official workbook */ }
      else {
        validationErrors.push(`row ${DATA_ROW_INDEX + offset + 1} (${sourceCode}): correction source name mismatch`);
        correctionMismatch = true;
        continue;
      }
      applied.push(`${correction.item}: ${correction.wrong} → ${correction.correct}`);
      correctionApplications++;
    }
    if (correctionMismatch) { skippedRows++; continue; }

    try {
      const parsed = {
        calories: parseNutrient(raw.calories), proteinG: parseNutrient(raw.proteinG),
        fatG: parseNutrient(raw.fatG), carbsG: parseNutrient(raw.carbsG),
      };
      for (const [key, nutrient] of Object.entries(parsed) as Array<[NutrientKey, ParsedNutrient]>) {
        markerCounts[nutrient.marker]++;
        if (nutrient.value === null) nullCounts[key]++;
      }
      if (Object.values(parsed).some((nutrient) => nutrient.marker !== "numeric")) rowsWithSpecialValues++;
      if (Object.values(parsed).some((nutrient) => nutrient.value === null)) rowsWithNullNutrition++;
      const featured = FEATURED_BY_CODE.get(sourceCode);
      const displayName = featured?.displayName ?? displayOfficialName(officialName);
      foods.push({ sourceCode, sourceVersion:MEXT_SOURCE_VERSION, officialName, displayName,
        normalizedDisplayName:normalizeFoodSearch(displayName), normalizedOfficialName:normalizeFoodSearch(officialName),
        category:FOOD_GROUPS[categoryCode], foodState:featured?.foodState ?? null,
        calories:parsed.calories.value, proteinG:parsed.proteinG.value, fatG:parsed.fatG.value, carbsG:parsed.carbsG.value,
        isFeatured:Boolean(featured), searchPriority:featured?.searchPriority ?? 0,
        nutritionMetadata:{ ...parsed, corrections:applied }, aliases:featured?.aliases ?? [] });
    } catch (error) {
      validationErrors.push(`row ${DATA_ROW_INDEX + offset + 1} (${sourceCode}): ${String(error)}`);
      skippedRows++;
    }
  }

  const featuredMapped = foods.filter((food) => food.isFeatured).map(({ sourceCode, displayName, officialName }) => ({ sourceCode, displayName, officialName }));
  const mappedCodes = new Set(featuredMapped.map((food) => food.sourceCode));
  const report: ImportQualityReport = {
    sourceVersion:MEXT_SOURCE_VERSION, sourceRows, normalizedRows:foods.length, skippedRows,
    duplicateSourceCodes:[...new Set(duplicateSourceCodes)].sort(), validationErrors,
    rowsWithSpecialValues, rowsWithNullNutrition, nullCounts, markerCounts, correctionApplications,
    featuredMapped, missingFeaturedCodes:FEATURED_FOODS.map((food) => food.sourceCode).filter((code) => !mappedCodes.has(code)),
    aliasCount:foods.reduce((sum, food) => sum + food.aliases.length, 0),
  };
  return { foods, report };
}
