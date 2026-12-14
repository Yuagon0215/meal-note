import postgres from "postgres";

const adminUrl = process.env.MIGRATION_DATABASE_URL;
const password = process.env.RUNTIME_DB_PASSWORD;
if (!adminUrl) throw new Error("MIGRATION_DATABASE_URL is required");
if (!password || password.length < 24) throw new Error("RUNTIME_DB_PASSWORD must contain at least 24 characters");

const sql = postgres(adminUrl, { max: 1, prepare: false, ssl: "require" });

try {
  await sql.unsafe(`do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'meal_runtime') then
      create role meal_runtime login nosuperuser noinherit nocreatedb nocreaterole nobypassrls;
    end if;
  end $$`);
  // PostgreSQL quotes the raw secret supplied as a bind parameter. URL-encoded
  // connection-string text is never used as the database password.
  const [{ passwordLiteral }] = await sql<Array<{ passwordLiteral: string }>>`
    select quote_literal(${password}) as "passwordLiteral"`;
  // Supavisor authenticates custom roles against a SCRAM verifier. Pin the
  // session setting so this stays correct if the project default changes.
  await sql.unsafe("set password_encryption = 'scram-sha-256'");
  // Supabase rejects ALTER ROLE statements that mention SUPERUSER attributes,
  // even when setting them to false. Those attributes are verified separately.
  await sql.unsafe(`alter role meal_runtime with login password ${passwordLiteral} valid until 'infinity'`);
  await sql.unsafe("grant meal_app to meal_runtime");
  await sql.unsafe("revoke create on schema public from meal_runtime");
  const [role] = await sql<Array<{ safe: boolean; hasPassword: boolean; valid: boolean }>>`select
    (r.rolcanlogin and not r.rolsuper and not r.rolinherit and not r.rolcreatedb and not r.rolcreaterole and not r.rolbypassrls) as safe,
    (a.rolpassword is not null) as "hasPassword",
    (r.rolvaliduntil is null or r.rolvaliduntil > now()) as valid
    from pg_roles r join pg_authid a on a.oid=r.oid where r.rolname='meal_runtime'`;
  if (!role?.safe || !role.hasPassword || !role.valid) throw new Error("meal_runtime credential verification failed");
  console.log("Runtime database role configured. No credential values were printed.");
} finally {
  await sql.end();
}
