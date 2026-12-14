# Self-hosting Meal Note

Start with a new, isolated Supabase project and a single deployment of the Next.js server. For a disposable local trial use [the demo](../README.md). The local demo stubs the bucket catalog so it cannot validate Storage permissions.

## Configure a persistent instance

1. Install Node 24.4+ on the 24.x line, run `npm ci` and `npm run mext:fetch`. Keep a private copy of `.env.example` as `.env.local` with owner-only permissions outside shared folders. Keep admin settings out of deployed runtime variables and unset conflicting shell variables.
2. In an empty Supabase project with Storage initialized, apply the SQL files in `supabase/migrations` in filename order as the migration owner using the SQL editor or migration tooling. Review role creation, extensions, bucket initialization and grants. For upgrades, back up DB and objects independently, rehearse on a disposable copy and apply only pending migrations.
3. On the setup machine set `MIGRATION_DATABASE_URL` to the administrator connection and `RUNTIME_DB_PASSWORD` to a fresh random value of at least 24 characters. Run `npm run db:setup-runtime-role` once. This sets the runtime role's password. Keep these two variables only in the secure provisioning environment. Use the full role name required by your pooler and URL-encode the password in connection URLs.
4. Set `DATABASE_URL` to the restricted `meal_runtime` connection with TLS. The login must be able to assume `meal_app`. Verify that it owns no tables and has no superuser or RLS bypass privileges. Run `npm run mext:prepare` and `npm run mext:import` against the intended empty instance. Check `imported` is 2538. Imports update the matching edition and rebuild its aliases in a transaction. Keep `INCLUDE_DEVELOPMENT_FIXTURES=false`.
5. Set `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and `SUPABASE_STORAGE_BUCKET=meal-photos`. Run `npm run storage:setup`. Check your Storage policies explicitly. The bucket is private, max 1 MiB, JPEG or WebP. Test anonymous denial, signed-in owner read, second-account denial and deletion on an isolated synthetic image. Configure a separate recovery path for object bytes.
6. Deploy with only the runtime connection, Storage settings, `APP_TIME_ZONE=Asia/Tokyo`, `SESSION_COOKIE_SECURE=true` and disabled fixtures. Build with `npm run build` and start with `npm start` behind HTTPS. For development on a private instance use `npm run dev -- -H 127.0.0.1` with local HTTP and secure cookies set to false. Never expose the development server. The supplied Vercel region is Tokyo. Configure trusted proxy headers, registration access and rate limits to suit the instance. Anyone reaching the signup form can register unless access is gated upstream.

## Check the boundary

The custom session identifies the account. The server selects the matching owner and lowers its login to `meal_app` inside transactions. RLS policies allow this shared application role to access multiple accounts. Browser roles must have no application table privileges. Keep DB and Storage keys on the server. The Storage key is privileged. A private bucket alone cannot establish user ownership.

Verify signup, logout, login, a saved meal, a second account and photo access before accepting real data. Rehearse [recovery](DATA_PRESERVATION.md) with fictional data. Test the installed PWA on your target devices. The browser tests emulate narrow touch screens and check the launch path and manifest icons. The Storage HTTP service is simulated. Live bucket permissions and recovery, installation on physical devices and standalone PWA behavior remain unverified.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `initdb` missing, extension unavailable or root refused | Install the server and contrib packages. Put their matching bin directory first in PATH and run as a regular OS user. |
| Port 3100 or 3101 in use | Stop your own earlier demo/test process first. The test refuses to reuse an existing app. |
| SHA-256 mismatch or blocked download | Compare both official links and the revision in [FOOD_IMPORT.md](FOOD_IMPORT.md). Place the matching workbooks in the documented local paths and run the verifier. Investigate any edition change before updating a digest. |
| Signup or session fails | Check migrations, role membership, TLS, cookie policy, forwarded host and origin. Never post the connection string or cookies. |
| Search is empty | Confirm import count, environment and account visibility settings. Fixtures are enabled only in the local demo/test by default. |
| Missing photos | Check bucket name, private policies, server credentials and matching object metadata. A database restore does not restore image bytes. |
