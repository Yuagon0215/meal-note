# Contributing to Meal Note

English and Japanese reports are welcome. A failing example for a food search,
an ambiguous setup step, or a correction to a translated label is a useful first
contribution. Read the [code of conduct](CODE_OF_CONDUCT.md) before joining in.
For suspected data exposure, follow the [private reporting process](SECURITY.md).

## Reproduce the change

Use Node.js 24 and npm. From the repository root, install the locked versions
and run a small test before setting up any services.

```sh
npm ci
npm test -- tests/unit/snapshot.test.ts
```

Pick a starting point for the behavior you want to change.

| Behavior | Implementation | First check |
| --- | --- | --- |
| Portions and gram conversions | `src/lib/meal-snapshot.ts`, `src/lib/nutrition.ts` | `npm test -- tests/unit/snapshot.test.ts tests/unit/nutrition.test.ts` |
| Finding a food | `src/lib/client-food-search.ts`, `src/lib/repositories/foods.ts` | `npm test -- tests/unit/food-search-client.test.ts tests/integration/food-search.test.ts` |
| Historical meals and food visibility | `src/lib/repositories/meals.ts`, `src/app/actions/foods.ts` | `npm test -- tests/integration/data-preservation.test.ts` |
| Calendar and daily log | `src/app/(app)/`, `src/components/` | Follow the [app setup](README.md) and exercise the relevant flow in a browser. |

The Vitest integration suite uses isolated PGlite databases. Browser tests
create accounts and write meals in a fresh local database per run. Run them only
against the disposable test environment described in the README. Use generated
examples for meals, images, weights and identities. Keep database exports,
browser traces, credentials and preservation reports outside the repository.

## Prepare a pull request

1. Search existing issues. For a data format, migration, or new dependency,
   describe the use case and compatibility impact before expanding the change.
2. Create a focused branch from the current default branch. Add a test that
   demonstrates the failure or the new behavior. Preserve existing cases.
3. For code changes, run the checks below in sequence. Include the commands,
   results and any untested behavior in the PR. Documentation changes can
   instead verify the relevant links and commands from a fresh checkout.

```sh
npm run mext:fetch
npm test
npm run typecheck
npm run lint
npm run build
```

For UI changes, record the viewport, browser and whether the test ran on a
physical device, an emulator or a desktop. Check keyboard focus and narrow
screens. For food-source changes include the publication, edition, food code,
field and raw value. Explain how missing values, trace amounts and rounding are
handled. Keep source attribution with the examples.

## Preserve existing records

Exercise a successful operation as user A and a rejected operation as user B
against the same synthetic fixture. Compare stored meal snapshots, daily totals,
template references, favorites, photos and achievements before and after.
Explain any expected differences. Include retries and separate database
connections when concurrent writes matter.

Add a new ordered migration for a schema change. Test both a fresh database and
the upgrade path. Rehearse recovery with synthetic data, including a separate
restore for any photo objects. Share only aggregate results. The
[data preservation guide](docs/DATA_PRESERVATION.md) describes the comparison
method and its limits.
