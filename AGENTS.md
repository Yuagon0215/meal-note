<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Meal Note working rules

- Use Node.js 24 and `npm ci`. Follow [CONTRIBUTING.md](CONTRIBUTING.md) for
  focused tests and the full verification sequence. Report skipped checks.
- Keep client data minimal. Check the session at each private entry point,
  scope repository queries by owner, and test rejection for a second user.
  Keep database access and Storage credentials in server-only modules.
- Preserve saved meal snapshots, unit conversions and template provenance.
  When changing food visibility or database writes, run
  `npm test -- tests/integration/data-preservation.test.ts`.
- Use isolated synthetic fixtures. Keep secrets, database exports, preservation
  baselines and browser traces out of patches and logs. Run browser tests only
  against disposable accounts and databases.
- Keep food-source attribution and edition metadata intact. Check both
  client and server search when changing normalization or ranking.
- Use new ordered migrations for deployed schemas. Describe the upgrade,
  verification and recovery path in the pull request.
