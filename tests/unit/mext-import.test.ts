import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import readWorkbook, { readSheet } from "read-excel-file/node";
import { describe, expect, it } from "vitest";
import { assertExpectedHeaders, MEXT_SHEET_NAME, normalizeMextRows, parseCorrections, parseNutrient, type SpreadsheetRow } from "@/lib/mext/parser";

function fixtureRows(): SpreadsheetRow[] {
  const rows = Array.from({ length:13 }, () => Array<unknown>(65).fill(null)) as SpreadsheetRow[];
  rows[2][3] = "食品名";
  rows[11][6] = "ENERC_KCAL";
  rows[11][9] = "PROT-";
  rows[11][12] = "FAT-";
  rows[11][20] = "CHOCDF-";
  Object.assign(rows[12], { 0:"01", 1:"01088", 3:"こめ　［水稲めし］　精白米　うるち米", 6:"156", 9:"2.5", 12:"0.3", 20:"37.1" });
  return rows;
}

describe("MEXT importer", () => {
  it("detects the exact required component identifiers", () => {
    expect(() => assertExpectedHeaders(fixtureRows())).not.toThrow();
    const missing = fixtureRows();
    missing[11][20] = "CHOAVL";
    expect(() => assertExpectedHeaders(missing)).toThrow(/CHOCDF-/);
  });

  it("parses numeric, estimated, trace, unmeasured, and missing values without flattening them to zero", () => {
    expect(parseNutrient("12.3")).toEqual({ value:12.3, raw:"12.3", marker:"numeric" });
    expect(parseNutrient("(12.3)")).toEqual({ value:12.3, raw:"(12.3)", marker:"estimated" });
    expect(parseNutrient("Tr")).toEqual({ value:null, raw:"Tr", marker:"trace" });
    expect(parseNutrient("(Tr)")).toEqual({ value:null, raw:"(Tr)", marker:"estimated_trace" });
    expect(parseNutrient("-")).toEqual({ value:null, raw:"-", marker:"unmeasured" });
    expect(parseNutrient(null)).toEqual({ value:null, raw:"", marker:"missing" });
    expect(() => parseNutrient("unknown")).toThrow(/Unsupported/);
  });

  it("preserves source code/version/raw official name and maps the confirmed featured food", () => {
    const { foods, report } = normalizeMextRows(fixtureRows(), []);
    expect(foods[0]).toMatchObject({ sourceCode:"01088", displayName:"白米", officialName:"こめ　［水稲めし］　精白米　うるち米", isFeatured:true });
    expect(foods[0].sourceVersion).toContain("2026-03-27");
    expect(report.normalizedRows).toBe(1);
  });

  it("validates the preserved official workbook and correction workbook", async () => {
    const sourcePath = "data/mext/raw/mext-standard-tables-2023.xlsx";
    const correctionPath = "data/mext/raw/mext-corrections-20260327.xlsx";
    const [rows, sheets, source] = await Promise.all([readSheet(sourcePath,MEXT_SHEET_NAME),readWorkbook(correctionPath),readFile(sourcePath)]);
    const corrections = parseCorrections(sheets.map(({ sheet, data }) => ({ sheet, data:data as SpreadsheetRow[] })));
    const { report } = normalizeMextRows(rows as SpreadsheetRow[], corrections);
    expect(createHash("sha256").update(source).digest("hex")).toBe("0d5a77077dd6cd91cbc2e6e317b8b218a38728c409eed452f1c10635a0d3099c");
    expect(report).toMatchObject({ sourceRows:2538, normalizedRows:2538, skippedRows:0, rowsWithNullNutrition:168, correctionApplications:9 });
    expect(report.duplicateSourceCodes).toEqual([]);
    expect(report.validationErrors).toEqual([]);
    expect(report.missingFeaturedCodes).toEqual([]);
  }, 20_000);
});
