# MEXT food import

## Official source

Source of truth is the Ministry of Education, Culture, Sports, Science and Technology (MEXT), **日本食品標準成分表（八訂）増補2023年**.

- Landing page: https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html
- Main table title: 日本食品標準成分表（八訂）増補2023年 第2章（データ）
- Main Excel: https://www.mext.go.jp/content/20260327-mxt_kagsei-mext-000029402_02.xlsx
- Main Excel SHA-256: `0d5a77077dd6cd91cbc2e6e317b8b218a38728c409eed452f1c10635a0d3099c`
- Explanation PDF: https://www.mext.go.jp/content/20260327-mxt_kagsei-mext-000029402_0001.pdf
- Correction title: 日本食品標準成分表（八訂）増補2023年 正誤（令和8年3月27日）
- Correction Excel: https://www.mext.go.jp/content/20260327-mxt_kagsei-mext-000029402_16.xlsx
- Correction Excel SHA-256: `fb61037c7f66af0db1fb0729977913a629bc17097bc3ff7bf75217f9110acabb`
- Downloaded: 2026-09-09

Run `npm run mext:fetch` to check or download both pinned Excel files from MEXT. These local inputs stay outside Git under `data/mext/raw`. The parser never writes to them. The generated normalized representation and quality report are under `data/mext/generated` and `data/mext/reports`.

## Exact column mapping

The importer verifies the component identifier row (Excel row 12) before reading data from sheet `表全体`. All values are per 100 g edible portion.

| App field | Excel column | Exact component identifier / header | Selection reason |
|---|---:|---|---|
| source food code | B | 食品番号 | Official five-digit food number |
| official name | D | 食品名 | Raw official food name, preserved verbatim |
| category | A | 食品群 | Official group code 01-18, mapped to the published group name |
| Calories | G | `ENERC_KCAL` | Published energy in kcal, not the adjacent kJ column |
| Protein | J | `PROT-` | General protein, not I / `PROTCAA` (amino-acid composition protein) |
| Fat | M | `FAT-` | General fat, not K / `FATNLEA` (triacylglycerol equivalents) |
| Carbohydrate | U | `CHOCDF-` | General carbohydrate, not available-carbohydrate, monosaccharide-equivalent, sugar-alcohol, or sugar columns |

## Correction handling

The 2026-03-27 main Excel already contains corrected values. The importer still parses sheet `本表第2章` in the correction workbook and overlays correction rows that exactly target `エネルギー kcal`, `たんぱく質`, `脂質`, `炭水化物`, or `食品名`. This makes the result reproducible if an older uncorrected copy is supplied and verifies the current corrected copy. Nine relevant corrections are applied/confirmed: four kcal corrections, two general-carbohydrate corrections, and three official-name corrections. Corrections for other component tables or components not used by this app are preserved in the raw correction workbook but are not projected into the app's P/F/C/kcal model.

## Special values

MEXT defines `0` as below the specified display threshold or not detected, `Tr` as a trace amount within the official sub-display interval, `-` as unmeasured, and parenthesized values as estimates.

| Raw value | Numeric column | Metadata marker |
|---|---:|---|
| ordinary numeric, including `0` | parsed number | `numeric` |
| `(12.3)` / `(0)` | 12.3 / 0 | `estimated` and original raw text |
| `Tr` | `NULL` | `trace` |
| `(Tr)` | `NULL` | `estimated_trace` |
| `-`, `－`, `―` | `NULL` | `unmeasured` |
| empty | `NULL` | `missing` |
| any unknown token | row validation failure; import stops | not silently ignored |

Trace and unmeasured values are never converted to zero. Foods with any null P/F/C/kcal remain searchable for source fidelity, but cannot be added to a meal or customized because exact nutrition calculation is impossible. `nutrition_metadata` preserves each raw token, marker, and applicable correction.

## Normalization and display

- `official_name` preserves the source cell verbatim.
- Default `display_name` only collapses source whitespace for UI readability; featured foods use an explicitly reviewed short name.
- Search normalization is centralized in `normalizeFoodSearch`: NFKC, trim, collapse whitespace, lowercase.
- Hiragana/katakana conversion and morphological analysis are intentionally not performed.
- Cooking states are not merged. All 2,538 source rows remain independent foods. Only reviewed featured mappings receive a short `food_state`; every result can reveal the complete official name.

## Pipeline and commands

```text
immutable official XLSX
  -> exact-header parse
  -> correction overlay
  -> normalized JSON
  -> validation + quality report
  -> transactional PostgreSQL upsert
```

```bash
npm run mext:fetch
npm run mext:prepare
npm run mext:import
```

`mext:prepare` does not require a database. `mext:import` reads `.env.local`, lowers the transaction to `meal_app`, and upserts in chunks. Use a dedicated connection with permission to assume the application role. Keep administrator credentials out of the runtime.The partial unique index on `(source_type, source_version, source_code)` for `MEXT` makes reimport idempotent. Alias rows for the imported version are replaced transactionally. User foods and meal snapshots are never updated.

## Validation and known limitations

Import fails for missing exact component identifiers, malformed codes, unknown food groups, duplicate source codes, unsupported value tokens, validation errors, or missing configured featured codes. The committed quality report records counts rather than silently dropping rows.

MEXT describes standard representative values, not a specific product or recipe. Trace values cannot be converted to exact numeric values without inventing data, so 168 foods with at least one null target component are view-only in Milestone 2. Search uses explicit aliases and PostgreSQL indexes; it does not attempt Japanese morphology, typo correction, or semantic search.
