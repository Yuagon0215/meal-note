# Meal Note

**Search Japanese food composition data offline, or run a Japanese-language diary on your own server.** Use the same ranking and portion calculations in either workflow. Each saved meal keeps its nutrient values and unit conversions, so editing the catalog leaves yesterday’s totals intact.

[![Verify Meal Note](https://github.com/Yuagon0215/meal-note/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Yuagon0215/meal-note/actions/workflows/ci.yml)
[![MIT for original code](https://img.shields.io/badge/code-MIT-087ea4)](LICENSE)
[![Node.js 24](https://img.shields.io/badge/Node.js-24.4%2B%20%2824.x%29-166534)](package.json)

[日本語](README.ja.md) · [Quick start](#quick-start) · [Local demo](#run-a-disposable-demo) · [Python and TypeScript](docs/CLI.md) · [Contribute](CONTRIBUTING.md)

<p align="center">
  <a href="docs/screenshots/phone.png"><img src="docs/screenshots/phone.png" width="29%" alt="Daily log · 朝食と栄養の記録"></a>
  <a href="docs/screenshots/summary.png"><img src="docs/screenshots/summary.png" width="29%" alt="Daily summary · 食事ごとの内訳"></a>
  <a href="docs/screenshots/calendar.png"><img src="docs/screenshots/calendar.png" width="29%" alt="Calendar · 記録日の選択"></a>
</p>

Daily log → meal breakdown → calendar. [Desktop view](docs/screenshots/daily.png). All four views use the same fictional day.

## Quick start

Use Node.js **24.4 or later on the 24.x line**. After cloning, the CLI works offline without npm installation, a database or a key.

```sh
git clone https://github.com/Yuagon0215/meal-note.git
cd meal-note
node scripts/food.ts ごはん 150
```

**Result** · 150 g cooked white rice (`01088`, 炊飯後) yields **234 kcal and 3.75 g protein**. JSON includes the food code, preparation, source edition, portion weight and macros. Check the preparation before comparing foods. [Full output and examples](docs/CLI.md) · [Python](examples/food.py) · [TypeScript](examples/food.ts)

The catalog contains 2,538 records. The CLI can calculate portions for 2,370 with complete numeric inputs. The catalog retains trace and unmeasured markers for the others. Try `node scripts/food.ts --sample デモ 150` to work with invented values.

出典　文部科学省「日本食品標準成分表（八訂）増補2023年」から引用・加工。 [Source, corrections and reuse](DATA_SOURCES.md)

## Run a disposable demo

> [!IMPORTANT]
> Use fictional data for evaluation. Photo isolation was tested with a simulated Storage API. We have not verified live Supabase bucket policies or object recovery, or PWA installation and standalone behavior on physical iOS and Android devices. Before storing real records, gate registration, test access with two accounts and an anonymous client, and rehearse recovery on your own isolated deployment. See the [self-hosting checklist](docs/SELF_HOSTING.md).

On macOS or Linux, install PostgreSQL server tools (16 or 17 with `pgcrypto` and `pg_trgm`). Run as an ordinary OS user. Put the server's bin directory on your PATH. On Ubuntu with PostgreSQL 16 it is `/usr/lib/postgresql/16/bin`. On Homebrew use the bin directory of `postgresql@17`.

```sh
node --version
initdb --version
pg_ctl --version
npm ci
npm run demo
```

Open [local signup](http://127.0.0.1:3100/signup). Register a fictional username and a throwaway passphrase of 15–128 characters. Under 朝 (breakfast), choose ＋ 食品を追加, search for 白米, select it, enter 150 g and save. Open 1日まとめ for the summary. The demo's fictional rice has 168 kcal per 100 g, so the total is 252 kcal. Demo figures differ from the official table.

Each run starts an empty, loopback-only PostgreSQL cluster with fresh credentials, applies the migrations and loads three sample foods. Stop with Ctrl+C. The temporary data lasts for that run. Use fictional records only. The demo emulates the bucket catalog and has no photo service. Stop it before running the browser tests or build in this checkout.

To reproduce the screenshots, select April 12, 2026 in the calendar. Log 150 g of 白米 and two 卵 for breakfast, 200 g of 白米 for lunch, and one 卵 for dinner. Open 1日まとめ to check **815 kcal** after rounding.

## Contribute a search example

Which Japanese food would you expect to find? [Open an issue](https://github.com/Yuagon0215/meal-note/issues/new/choose) with the query, cooking state and expected food code, or add a small ranking test using the [contribution guide](CONTRIBUTING.md). Japanese and English are welcome. Use fictional examples. Report security concerns [privately](SECURITY.md).

## Verify a clean checkout

The first fetch needs access to MEXT. Existing verified inputs are reused. Chromium is required for the last step. On Linux install its OS dependencies with `npx playwright install --with-deps chromium` if needed.

```sh
npm run mext:fetch
npm run mext:prepare
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

The importer should report 2,538 normalized rows and zero skipped rows. Vitest exercises isolated PGlite databases, including backup restoration and cross-account access. Playwright starts a separate local server on port 3101 and a fresh database. It checks persistence, narrow touch layouts, manifest assets and photo isolation across accounts. Only the Storage HTTP service is simulated in the photo test. Verify provider policies separately.

## Deploy a private instance

Follow the [self-hosting guide](docs/SELF_HOSTING.md) for Supabase PostgreSQL and private Storage, secrets, recovery and troubleshooting. The UI is Japanese. The PWA needs network access to save records.

```mermaid
flowchart LR
  A[Browser] -->|session cookie| B[Next.js app]
  B -->|owner-scoped SQL| C[(PostgreSQL)]
  B -->|authorized photo requests| D[Private Storage]
  E[MEXT workbooks] --> F[Parser and validation]
  F --> G[Versioned catalog]
  G --> H[Offline CLI]
  F -->|explicit import| C
```

Read the [architecture notes](docs/ARCHITECTURE.md), [security policy](SECURITY.md), [roadmap](ROADMAP.md) and [changelog](CHANGELOG.md). Reports in Japanese or English are welcome. Include a fictional reproduction and keep private records out of issues.

## License

[MIT](LICENSE) applies to original code owned by Yuagon0215. Food data and third-party materials have [separate terms](DATA_SOURCES.md). For the private project's development record and the start of this repository, see the [changelog](CHANGELOG.md).
