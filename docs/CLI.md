# Offline food lookup

Search Japanese ingredients and scale energy and macros to a portion using
Meal Note's ranking and calculation code. From the project root, use **Node.js
24.4+ on the 24.x line**. The CLI reads the committed JSON catalog offline,
even before `npm ci`. It requires no database, account or API credentials.

```sh
node scripts/food.ts --help
node scripts/food.ts ごはん 150
```

The second command prints this JSON. Preserve the leading zero in the food code.

```json
[
  {
    "sourceCode": "01088",
    "sourceVersion": "八訂増補2023年（2026-03-27正誤反映）",
    "displayName": "白米",
    "officialName": "こめ　［水稲めし］　精白米　うるち米",
    "foodState": "炊飯後",
    "grams": 150,
    "nutrition": {
      "calories": 234,
      "proteinG": 3.75,
      "fatG": 0.44999999999999996,
      "carbsG": 55.650000000000006
    }
  }
]
```

## Try it with invented data

```sh
node scripts/food.ts --sample デモ 150
```

This reads [two fictional foods](../examples/foods.json). The first result
is `demo-01`, a 150 g portion with 180 kcal, 4.5 g protein, 0 g fat and
40.5 g carbohydrates. The exact alias `デモ` takes priority over a featured
partial match. Use this sample for integration tests.

## Choose a preparation

```sh
npm run --silent food -- ﾊﾞﾅﾅ
npm run --silent food -- "鶏むね肉"
```

Without a weight, each result is for 100 g of edible portion. Half-width
`ﾊﾞﾅﾅ` matches both raw banana (`07107`, 93 kcal) and dried banana
(`07108`, 314 kcal). Check `officialName` for the complete preparation even
when the short `foodState` label is null. The second query finds raw,
skinless chicken breast (`11220`, 105 kcal).

## Reuse the calculation

```sh
node examples/food.ts
python3 examples/food.py
```

Both examples print `白米 150 g 234 kcal` and check for the specific code.

- [TypeScript](../examples/food.ts) calls `lookupFoods(rows, query, grams)`
  in process. It reads the catalog once, so a batch job can reuse the rows.
- [Python](../examples/food.py) invokes Node.js with an argument list and parses
  UTF-8 JSON with the standard library. A failed command raises
  `subprocess.CalledProcessError`. A successful query can still have no matches.

## Interface

- Pass one name or alias and optionally a positive decimal weight up to
  100,000 grams. Use `37.5` for 37.5 g. Quote multiword queries.
  Add `--sample` for synthetic data.
- Standard output contains a JSON array of up to 20 results. An unmatched query
  returns `[]`. Invalid arguments or unavailable files produce a diagnostic on
  standard error and exit code 1. For example, `node scripts/food.ts ごはん 1kg`
  fails because the weight must be a number in grams.
- Each row includes the source code as a string, source version, display and
  official names, preparation state where available, grams and `nutrition`.
  Keep leading zeros in codes. Calories are kcal, and `proteinG`, `fatG` and
  `carbsG` are grams per requested portion. Values use unrounded floating-point
  arithmetic. Round only for display.
- Matching uses Unicode NFKC, whitespace normalization, lowercasing and the
  catalog's explicit aliases. The CLI excludes rows with missing, trace or
  unmeasured target values. This leaves 2,370 of 2,538 rows eligible.
  Measured zero remains valid. For estimates,
  correction details and trace flags, consult the generated catalog's
  `nutritionMetadata` under the same source code and version.

## Reproduce an export

Save `sourceVersion` together with `sourceCode`, portion weight and the
returned nutrient values. A food number identifies a row within an edition.
For example, this catalog pairs `01088` with
`八訂増補2023年（2026-03-27正誤反映）`. The sample uses `synthetic` and
`demo-*` codes. Record the project revision (`git rev-parse HEAD`) alongside
batch exports to identify the exact parser, aliases and calculation code.
When switching editions, compare source versions and preserve older results
for historical meals.

To regenerate `data/mext/generated/mext-foods-2023.json`, install dependencies
with `npm ci`, then run `npm run mext:fetch` and `npm run mext:prepare`.
The [import guide](FOOD_IMPORT.md) explains the source hashes and transformations.
Keep the [source attribution](../DATA_SOURCES.md) with derived data.

The food data comes from the [MEXT tables](https://www.mext.go.jp/a_menu/syokuhinseibun/index.htm).
出典：日本食品標準成分表（八訂）増補2023年。Meal Note applies the March 2026
corrections, adds display names and aliases, and scales values by portion.
