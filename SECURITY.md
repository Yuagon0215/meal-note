# Security and privacy

## Report privately

Use **Security → Advisories → Report a vulnerability** on the repository when
available. If that option is missing, contact the maintainer through a verified
private channel on their GitHub profile. If neither channel is available, ask
for a private reporting channel without describing the incident publicly.

Include the affected version or commit, the expected boundary, the observed
behavior and minimal steps using synthetic accounts on a disposable instance.
Examples include another account's food appearing after a sign-out, a private
photo being returned to the wrong viewer, and a migration changing old meals.
Keep credentials, raw traces, cookies, account IDs, project URLs, photos and
personal health records out of reports. If you encounter real user data, stop
testing and report the affected surface privately.

The default branch is the target for fixes. Older tags have no guaranteed
backports. Maintainers should confirm receipt privately, reproduce the issue on
an isolated fixture, assess affected versions, and coordinate a fix and
disclosure with the reporter. A regression test should cover both the permitted
operation and the denied operation.

## Deployment boundaries

- Derive the user from the server session. Scope each private query and
  mutation to that user. The shared application database role cannot identify
  the person making a request on its own.
- Use the restricted runtime login for the app. Keep migration, role-setup
  and test credentials out of the deployed environment. Expose no secrets
  through `NEXT_PUBLIC_*`, build output or browser logs.
- Keep the photo bucket private. A server Storage credential can bypass
  row-level policies. Resolve the object path through an owned metadata row
  before fetching it, and verify that anonymous access is denied.
- Serve deployed instances over HTTPS. Configure the reverse proxy to replace
  client-supplied forwarding headers with trusted values. Check session cookie
  flags, mutation origins and rate limits after changing proxies.
- Back up the database and photo objects separately. Verify restoration and
  referential integrity using synthetic records before relying on a recovery
  procedure. Restrict access to backups and comparison keys.

For a suspected credential exposure, notify the credential owner privately.
The owner should revoke or rotate the affected credential, review access logs
and verify the replacement. Removing the visible value alone leaves old copies
and previously issued credentials in circulation.
