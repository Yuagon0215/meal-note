# Roadmap

These priorities guide discussion. They carry no fixed delivery dates.

| Priority | Work | Evidence that would close it |
| --- | --- | --- |
| First installation | Validate the setup with a developer new to Meal Note. | A fresh install report with OS, Node version, commands, first successful search and any missing steps. |
| Catalog updates | Make changes across Japanese food-table editions reviewable. | A fixture showing added, removed and corrected codes, with unchanged historical meals and explicit missing-value handling. |
| Recovery | Rehearse database and private photo restoration on an independent test instance. | Aggregate before/after results, object checksum matches, elapsed time and documented unresolved differences. |
| Mobile access | Check daily logging and food organization across installed iOS, Android and keyboard-only desktop sessions. | A device matrix that separates physical-device results from browser emulation and includes focus restoration. |

## Suggest a change

Open a feature request with one workflow, an example and the expected
result. State which data should stay unchanged. A small reproducible fixture
is particularly useful for search ranking and portion conversion. For private
or security-sensitive behavior use [SECURITY.md](SECURITY.md).

## Maintenance rhythm

The proposed weekly review covers new reports, dependency updates and the
smallest reproducible case for each regression. Suspected data exposure and
history loss take priority. Before tagging a release, review the changelog,
verify setup from a clean checkout, run the relevant browser and database
checks, and record known limitations and recovery steps.
