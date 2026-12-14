import { createHmac, type Hmac } from "node:crypto";
import { readFile, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import postgres from "postgres";
import { baselineQueries, storageQueries, streakQuery } from "./data-preservation-queries.ts";

type Group = { count: number; digest: string };
export type Groups = Record<string, Group>;
type Row = { owner: string | null; payload: string };
type Baseline = {
  version: 1;
  capturedAt: string;
  asOf: string;
  timeZone: string;
  keyId: string;
  storageCatalogue: boolean;
  datasets: Record<string, Groups>;
};

export function digestRows(key: Uint8Array, dataset: string, rows: readonly Row[]): Groups {
  const hmac = (tag: string, value: string) => createHmac("sha256", key).update(JSON.stringify([tag, value]));
  const groups = new Map<string, { mac: Hmac; count: number }>();
  for (const { owner, payload } of rows) {
    const token = owner === null ? "shared" : hmac("owner", owner).digest("hex");
    let group = groups.get(token);
    if (!group) {
      group = { mac: hmac(dataset, token), count: 0 };
      groups.set(token, group);
    }
    group.mac.update(JSON.stringify(payload));
    group.count++;
  }
  return Object.fromEntries([...groups].map(([owner, { count, mac }]) => [owner, { count, digest: mac.digest("hex") }]));
}

export function changedGroups(before: Groups, after: Groups): number {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(owner =>
    before[owner]?.count !== after[owner]?.count || before[owner]?.digest !== after[owner]?.digest
  ).length;
}

async function requirePrivate(path: string, directory: boolean) {
  const metadata = await stat(path);
  if (metadata.uid !== process.getuid?.() || (metadata.mode & 0o077) ||
      (directory ? !metadata.isDirectory() : !metadata.isFile())) {
    throw new Error("Baseline paths must be private to the operator.");
  }
}

async function readOnly<T>(url: string, operation: (sql: postgres.TransactionSql) => Promise<T>) {
  const client = postgres(url, { prepare: false, max: 1, connect_timeout: 10, onnotice: () => {} });
  try {
    return await client.begin("isolation level repeatable read read only", async sql => {
      await sql`set local statement_timeout = '15s'`;
      await sql`set local timezone = 'UTC'`;
      return operation(sql);
    }) as T;
  } finally {
    await client.end({ timeout: 5 });
  }
}

function checkedDate(text: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) ||
      new Date(text + "T00:00:00Z").toISOString().slice(0, 10) !== text) throw new Error("Invalid date");
  return text;
}

async function capture(destination: string) {
  const { DATABASE_URL, APP_TIME_ZONE, MEAL_NOTE_BASELINE_KEY_FILE, MEAL_NOTE_BASELINE_AS_OF,
    MEAL_NOTE_BASELINE_STORAGE_READER_URL, SUPABASE_STORAGE_BUCKET } = process.env;
  if (!DATABASE_URL || !MEAL_NOTE_BASELINE_KEY_FILE) throw new Error("Missing capture configuration");
  await requirePrivate(dirname(destination), true);
  await requirePrivate(MEAL_NOTE_BASELINE_KEY_FILE, false);
  const key = await readFile(MEAL_NOTE_BASELINE_KEY_FILE);
  if (key.length !== 32) throw new Error("Invalid baseline key");
  const timeZone = APP_TIME_ZONE ?? "Asia/Tokyo";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format();
  const asOf = checkedDate(MEAL_NOTE_BASELINE_AS_OF ?? today);
  if (asOf > today) throw new Error("Future baseline date");
  const capturedAt = new Date().toISOString();
  const datasets = await readOnly(DATABASE_URL, async sql => {
    await sql`set local role meal_app`;
    const result: Record<string, Groups> = {};
    for (const [name, query] of Object.entries(baselineQueries)) {
      result[name] = digestRows(key, name, await sql.unsafe<Row[]>(query));
    }
    result.streaks = digestRows(key, "streaks", await sql.unsafe<Row[]>(streakQuery, [asOf]));
    return result;
  });
  if (MEAL_NOTE_BASELINE_STORAGE_READER_URL) {
    const bucket = SUPABASE_STORAGE_BUCKET ?? "meal-photos";
    await readOnly(MEAL_NOTE_BASELINE_STORAGE_READER_URL, async sql => {
      const [state] = await sql`select public from storage.buckets where id = ${bucket}`;
      if (state?.public !== false) throw new Error("Private photo bucket not confirmed");
      const refs = digestRows(key, "photoReferences", await sql.unsafe<Row[]>(baselineQueries.photoReferences));
      if (changedGroups(datasets.photoReferences, refs)) throw new Error("Photo references differ between readers");
      for (const [name, query] of Object.entries(storageQueries)) {
        datasets[name] = digestRows(key, name, await sql.unsafe<Row[]>(query, [bucket]));
      }
    });
  }
  const report: Baseline = {
    version: 1, capturedAt, asOf, timeZone, datasets,
    keyId: createHmac("sha256", key).update("meal-note-preservation-v1").digest("hex"),
    storageCatalogue: !!MEAL_NOTE_BASELINE_STORAGE_READER_URL,
  };
  await writeFile(destination, JSON.stringify(report, null, 2) + "\n", { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({
    capturedAt, asOf, timeZone, storageCatalogue: report.storageCatalogue,
    counts: Object.fromEntries(Object.entries(datasets).map(([name, groups]) => [
      name, Object.values(groups).reduce((sum, group) => sum + group.count, 0),
    ])),
  }, null, 2));
}

async function compare(beforePath: string, afterPath: string) {
  await requirePrivate(beforePath, false);
  await requirePrivate(afterPath, false);
  const before: Baseline = JSON.parse(await readFile(beforePath, "utf8"));
  const after: Baseline = JSON.parse(await readFile(afterPath, "utf8"));
  const names = Object.keys(baselineQueries).concat("streaks", before.storageCatalogue ? Object.keys(storageQueries) : []);
  if (before.version !== 1 || after.version !== 1 || before.keyId !== after.keyId || before.asOf !== after.asOf ||
      before.timeZone !== after.timeZone || before.storageCatalogue !== after.storageCatalogue ||
      names.some(name => !before.datasets[name] || !after.datasets[name])) throw new Error("Incompatible baselines");
  const changes = names.map(name => [name, changedGroups(before.datasets[name], after.datasets[name])] as const);
  const changed = Object.fromEntries(changes.filter(([, count]) => count > 0));
  const identical = Object.keys(changed).length === 0;
  console.log(JSON.stringify({ identical, changedGroups: changed }, null, 2));
  if (!identical) process.exitCode = 1;
}

async function main() {
  const [command, first, second] = process.argv.slice(2);
  if (command === "capture" && first && !second) return capture(first);
  if (command === "compare" && first && second) return compare(first, second);
  throw new Error("Invalid arguments");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    // Drivers can put query parameters, hostnames, or row contents in errors.
    const code = (error as { code?: unknown })?.code;
    const safeCode = typeof code === "string" && /^[A-Z0-9_]{2,30}$/.test(code) ? code : "CHECK_CONFIGURATION";
    console.error(`Data preservation check failed (${safeCode}). No query detail emitted.`);
    process.exitCode = 1;
  });
}
