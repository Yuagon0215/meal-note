## Change / 変更内容

Describe the user-visible behavior, the affected data and the related issue.
English or Japanese is welcome. 日本語でも記入できます。

## Verification / 検証

| Check | Command, result and evidence |
| --- | --- |
| New behavior and regression tests | |
| Typecheck, lint and build | |
| Browser and installed iPhone PWA | Physical device, simulated or untested |
| Remaining risks and untested cases | |

## Data changes / データ保全

Follow `docs/DATA_PRESERVATION.md`. Explain any items that do not apply.

- [ ] Compared the same isolated fixture before and after. Only expected fields changed.
- [ ] Verified Server Action or API authorization for a second user and protected the shared food catalog.
- [ ] Compared meal snapshots, daily nutrients, favorites, templates, photos, streaks and saved achievements.
- [ ] Checked retries, repeated submissions and concurrent operations from separate connections.
- [ ] Rehearsed migration and restore on synthetic data. Recorded backup scope, recovery time, acceptable data loss and rollback owner.

Include the comparison command and aggregate expected and observed differences.
Exclude real records, secrets, private baselines and unredacted traces.
