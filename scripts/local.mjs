// A fresh loopback-only PostgreSQL instance for every demo or browser test.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempDisposable, readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { startTestStorage } from "../tests/e2e/support/storage.mjs";

const mode = process.argv[2];
if (!["demo", "e2e"].includes(mode)) throw new Error("Choose demo or e2e");
await using scratch = await mkdtempDisposable(join(tmpdir(), "meal-note-"));
const root = scratch.path;
const cluster = join(root, "pg");
const adminPassword = randomBytes(32).toString("hex");
const runtimePassword = randomBytes(32).toString("hex");
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const endpoint = "127.0.0.1:" + port + "/postgres";

async function bootstrap() {
  const sql = postgres("postgresql://postgres:" + adminPassword + "@" + endpoint, {
    max: 1, prepare: false, onnotice: () => {},
  });
  try {
    await sql.unsafe(`
      create role anon;
      create role authenticated;
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean,
        file_size_limit integer, allowed_mime_types text[]);
      create role meal_runtime login noinherit nobypassrls password '${runtimePassword}';
    `);
    const dir = "supabase/migrations";
    for (const name of (await readdir(dir)).filter(name => name.endsWith(".sql")).sort()) {
      await sql.unsafe(await readFile(join(dir, name), "utf8"));
    }
    await sql.unsafe("grant meal_app to meal_runtime");
    await sql.unsafe(await readFile("supabase/seed.sql", "utf8"));
  } finally {
    await sql.end();
  }
}

const pwFile = join(root, "initial-password");
await writeFile(pwFile, adminPassword + "\n", { mode: 0o600, flag: "wx" });
execFileSync("initdb", ["-D", cluster, "-U", "postgres", "-A", "scram-sha-256",
  "--pwfile=" + pwFile, "--locale=C", "-E", "UTF8"]);
execFileSync("pg_ctl", ["-D", cluster, "-l", join(root, "postgres.log"), "-o",
  "-h 127.0.0.1 -p " + port + " -c unix_socket_directories=''", "-w", "start"]);
let child;
function stop() { child?.kill("SIGTERM"); }
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
try {
  await bootstrap();
  await using storage = mode === "e2e" ? await startTestStorage() : null;
  const env = {
    ...process.env,
    DATABASE_URL: "postgresql://meal_runtime:" + runtimePassword + "@" + endpoint,
    MIGRATION_DATABASE_URL: "", E2E_DATABASE_URL: "", RUNTIME_DB_PASSWORD: "",
    SUPABASE_SECRET_KEY: storage?.key ?? "", SUPABASE_SERVICE_ROLE_KEY: "",
    SUPABASE_URL: storage?.url ?? "", SUPABASE_STORAGE_BUCKET: "meal-photos",
    INCLUDE_DEVELOPMENT_FIXTURES: "true", SESSION_COOKIE_SECURE: "false",
    APP_TIME_ZONE: "Asia/Tokyo", MEAL_NOTE_LOCAL: mode, NEXT_TELEMETRY_DISABLED: "1",
  };
  const args = mode === "demo"
    ? ["node_modules/next/dist/bin/next", "dev", "--webpack", "-H", "127.0.0.1", "-p", "3100"]
    : ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(3)];
  child = spawn(process.execPath, args, { stdio: "inherit", env });
  const [code, signal] = await once(child, "exit");
  process.exitCode = code ?? (signal === "SIGTERM" ? 143 : 1);
  if (code === 0) storage?.assertEmpty();
} finally {
  execFileSync("pg_ctl", ["-D", cluster, "-m", "fast", "-w", "stop"]);
}
