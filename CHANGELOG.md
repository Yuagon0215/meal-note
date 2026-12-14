# Changelog

## Unreleased · first standalone distribution

This repository starts with an audited source snapshot. Its Git history starts
here. No earlier commits, release tags, private comments or author addresses
were imported.

- Added a temporary PostgreSQL demo, a small JSON CLI, executable Python and
  TypeScript examples, and a reproducible food-table import.
- Added browser checks for mobile launch, manifest icons and per-account
  photo access. Storage is simulated locally for the photo test.
- Added a restricted CI workflow, bilingual setup, contribution and security
  guidance. Original code is MIT licensed. [Food terms](DATA_SOURCES.md) apply
  separately.

## Private predecessor · September 9 – November 26, 2026

The original private repository recorded **64 commits** in this period,
including **11 merged pull requests** authored by the maintainer. These are
historical maintenance figures for a single-developer project. They do not
represent activity in this repository, independent review or third-party use.

September focused on the basic log, authentication and mobile entry. Template
controls were refined through early October. November brought goal history,
navigation fixes and safeguards for food organization. Regression fixtures
checked that changing visibility preserved past meals and template links.
A database guard addressed legacy deletion paths. The current
[preservation guide](docs/DATA_PRESERVATION.md) explains how to compare and
restore synthetic records. Test counts depend on the revision being tested.


### For people logging meals

- Hide an official food for one account, or move a personal food to the trash
  and restore it while retaining its links to historical meals and templates.
- Record a new personal food directly from the daily log. Reapplying a template
  fills missing template items while retaining edits to existing meal rows.
- Review past days and saved protein, fat and carbohydrate goals in the
  optional Beast dashboard. The installed app opens on the current day.

### Private baseline tag v1.0.0 · 2026-09-13

This historical tag marks the original application baseline.

- Log food using a searchable Japanese food catalog and personal entries.
  Save portions and nutrient values with each meal.
- Copy a previous day's meal, edit reusable templates and review daily totals
  from the calendar.
- Store daily weight and private meal photos. Use account sessions and
  rate-limited authentication.
