import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import readWorkbook, { readSheet } from "read-excel-file/node";
import postgres from "postgres";
import { normalizeFoodSearch } from "../src/lib/search-normalization.ts";
import { MEXT_SHEET_NAME, normalizeMextRows, parseCorrections, type SpreadsheetRow } from "../src/lib/mext/parser.ts";

const ROOT = process.cwd();
const SOURCE_PATH = resolve(ROOT, "data/mext/raw/mext-standard-tables-2023.xlsx");
const CORRECTIONS_PATH = resolve(ROOT, "data/mext/raw/mext-corrections-20260327.xlsx");
const GENERATED_DIR = resolve(ROOT, "data/mext/generated");
const REPORT_DIR = resolve(ROOT, "data/mext/reports");

async function prepare() {
  const [rows, correctionSheets] = await Promise.all([
    readSheet(SOURCE_PATH, MEXT_SHEET_NAME),
    readWorkbook(CORRECTIONS_PATH),
  ]);
  const corrections = parseCorrections(correctionSheets.map(({ sheet, data }) => ({ sheet, data: data as SpreadsheetRow[] })));
  const result = normalizeMextRows(rows as SpreadsheetRow[], corrections);
  if (result.report.validationErrors.length || result.report.duplicateSourceCodes.length || result.report.missingFeaturedCodes.length) {
    throw new Error(`MEXT validation failed: ${JSON.stringify(result.report, null, 2)}`);
  }
  await Promise.all([mkdir(GENERATED_DIR, { recursive:true }), mkdir(REPORT_DIR, { recursive:true })]);
  await Promise.all([
    writeFile(resolve(GENERATED_DIR, "mext-foods-2023.json"), `${JSON.stringify(result.foods, null, 2)}\n`),
    writeFile(resolve(REPORT_DIR, "import-report.json"), `${JSON.stringify(result.report, null, 2)}\n`),
  ]);
  return result;
}

async function importFoods() {
  const { foods, report } = await prepare();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required for import");
  const client = postgres(databaseUrl, { max:1, prepare:false, idle_timeout:20, connect_timeout:10 });
  try {
    const imported = await client.begin(async (sql) => {
      await sql.unsafe("set local role meal_app");
      for (let start = 0; start < foods.length; start += 200) {
        const records = foods.slice(start, start + 200).map((food) => ({
          source_type:"MEXT", source_code:food.sourceCode, source_version:food.sourceVersion,
          official_name:food.officialName, display_name:food.displayName,
          normalized_display_name:food.normalizedDisplayName, normalized_official_name:food.normalizedOfficialName,
          category:food.category, food_state:food.foodState,
          nutrition_basis_quantity:100, nutrition_basis_unit:"g", default_unit:"g",
          calories:food.calories, protein_g:food.proteinG, fat_g:food.fatG, carbs_g:food.carbsG,
          is_featured:food.isFeatured, search_priority:food.searchPriority,
          nutrition_metadata:sql.json(food.nutritionMetadata), deleted_at:null,
        }));
        await sql`insert into foods ${sql(records)}
          on conflict (source_type, source_version, source_code) where source_type = 'MEXT'
          do update set official_name=excluded.official_name, display_name=excluded.display_name,
            normalized_display_name=excluded.normalized_display_name, normalized_official_name=excluded.normalized_official_name,
            category=excluded.category, food_state=excluded.food_state,
            nutrition_basis_quantity=excluded.nutrition_basis_quantity, nutrition_basis_unit=excluded.nutrition_basis_unit,
            default_unit=excluded.default_unit, calories=excluded.calories, protein_g=excluded.protein_g,
            fat_g=excluded.fat_g, carbs_g=excluded.carbs_g, is_featured=excluded.is_featured,
            search_priority=excluded.search_priority, nutrition_metadata=excluded.nutrition_metadata,
            deleted_at=null, updated_at=now()`;
      }
      await sql`delete from food_aliases where food_id in
        (select id from foods where source_type='MEXT' and source_version=${report.sourceVersion})`;
      const aliases = foods.flatMap((food) => food.aliases.map((alias) => ({ sourceCode:food.sourceCode, alias })));
      if (aliases.length) {
        const aliasRecords = [];
        for (const item of aliases) {
          const [food] = await sql<Array<{ id:string }>>`select id from foods where source_type='MEXT'
            and source_version=${report.sourceVersion} and source_code=${item.sourceCode}`;
          aliasRecords.push({ food_id:food.id, alias:item.alias, normalized_alias:normalizeFoodSearch(item.alias) });
        }
        await sql`insert into food_aliases ${sql(aliasRecords)} on conflict (food_id, normalized_alias) do update set alias=excluded.alias`;
      }
      const [count] = await sql<Array<{ count:number }>>`select count(*)::int count from foods
        where source_type='MEXT' and source_version=${report.sourceVersion} and deleted_at is null`;
      return count.count;
    });
    console.log(JSON.stringify({ imported, report }, null, 2));
  } finally {
    await client.end();
  }
}

const command = process.argv[2] ?? "prepare";
if (command === "prepare") {
  const { report } = await prepare();
  console.log(JSON.stringify(report, null, 2));
} else if (command === "import") {
  await importFoods();
} else {
  throw new Error("Usage: npm run mext:prepare or npm run mext:import");
}
