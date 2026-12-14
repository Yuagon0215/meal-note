import "server-only";
import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  client ??= postgres(url, {
    max: 1,
    idle_timeout: 20,
    connect_timeout: 10,
    prepare: false,
  });
  return client;
}

/**
 * Supabase's transaction pooler does not preserve startup `role` parameters.
 * Every application operation therefore runs in a transaction that lowers its
 * privileges locally before any repository query is executed.
 */
export function withDb<T>(operation: (sql: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return db().begin(async (sql) => {
    await sql.unsafe("set local role meal_app");
    return operation(sql);
  }) as unknown as Promise<T>;
}

export function withReadOnlyDb<T>(operation: (sql: postgres.TransactionSql) => Promise<T>): Promise<T> {
  return db().begin("isolation level repeatable read read only", async (sql) => {
    await sql`set local role meal_app`;
    return operation(sql);
  }) as unknown as Promise<T>;
}
