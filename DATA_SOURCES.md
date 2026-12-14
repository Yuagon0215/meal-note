# Food data and third-party materials

**出典　文部科学省「日本食品標準成分表（八訂）増補2023年」から引用・加工。** 令和8年3月27日付の正誤を反映し、検索用の別名と表示名を追加しています。

MEXT permits use of the food composition data and requests identification of the source for reuse, including applications. Keep the edition and attribution with exports and derived interfaces. The ministry publishes the [usage guidance](https://www.mext.go.jp/a_menu/syokuhinseibun/index.htm) and [source tables](https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html).

| Material | Origin and handling |
| --- | --- |
| Excel table and corrections | Downloaded directly from MEXT by `npm run mext:fetch`. Both SHA-256 digests are pinned in the [import guide](docs/FOOD_IMPORT.md). Originals are ignored by Git. The notes PDF is linked for reference. |
| `data/mext/generated` and `data/mext/reports` | Meal Note normalizes the source, overlays corrections, preserves official names, codes and markers, and adds aliases, preparation labels and ranking. The JSON contains 2,538 records per 100 g edible portion. Preserve source attribution and describe further changes. |
| `examples/foods.json`, `supabase/seed.sql` and screenshots | Synthetic examples. The two CLI fixtures and three demo foods use invented values. Screenshots show only a local demonstration. The geometric app icons in `public/` were drawn for this project. No external food photographs or fonts are distributed. |
| Code and dependencies | The [MIT License](LICENSE) covers only original code for which Yuagon0215 holds the rights. It does not relicense the food tables, their corrections or other third-party material. MEXT source data and third-party packages retain their own terms. Review package licenses and notices before distributing bundled runtimes, particularly image-processing binaries. |

Keep trace, estimated and unmeasured markers distinct from zero. Use `nutritionMetadata` and the source version for repeatable comparisons. Search and portion calculations are Meal Note's implementation. The values represent standard foods and vary by recipe and brand.

## Distribution boundary

This source distribution includes the normalized table and its processing
report. It omits the original office documents, installed dependencies,
build artifacts and user uploads. For a derived catalog, identify MEXT, the
edition and correction date, note your transformations and keep the source
link with the export. Do not imply MEXT endorsement.

Before distributing a compiled image or bundled application, inventory the
components actually included. The [lockfile](package-lock.json) records package
versions and declared licenses, including platform-specific alternatives.
Review the shipped notices for libvips (LGPL), Lightning CSS (MPL) and
caniuse-lite (CC BY) where applicable. A source-only review cannot establish
compliance for a downstream binary distribution.
