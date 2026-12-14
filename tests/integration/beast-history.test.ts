import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getBeastHistory } from "@/lib/repositories/beast-history";

const pg = new PGlite();

vi.mock("@/lib/db", () => ({
  withReadOnlyDb: <T>(operation: (sql: unknown) => Promise<T>) =>
    pg.transaction(async tx => {
      await tx.exec("set transaction isolation level repeatable read read only; set local role meal_app");
      // Run the repository's real queries with PostgreSQL parameters.
      const query = (text: string, values: unknown[]) => tx.query(text, values).then(result => result.rows);
      const sql = (template: TemplateStringsArray, ...values: unknown[]) =>
        query(template.reduce((text, part, index) => text + (index ? `$${index}` : "") + part, ""), values);
      return operation(Object.assign(sql, { unsafe: query }));
    }),
}));

const date = "2026-11-19";
const weekEnd = "2026-11-22";

beforeAll(async () => {
  await pg.exec(`
    create role meal_app nologin;
    create table meal_items (
      user_id text not null, eaten_on date not null, protein_g numeric, fat_g numeric, carbs_g numeric
    );
    create table beast_achievements (
      user_id text not null, achieved_on date not null,
      protein_target numeric, fat_target numeric, carbs_target numeric,
      protein_total numeric, fat_total numeric, carbs_total numeric,
      notification_shown_at timestamptz, celebration_seen_at timestamptz,
      unique (user_id, achieved_on)
    );
    alter table meal_items enable row level security;
    alter table beast_achievements enable row level security;
    grant select on meal_items, beast_achievements to meal_app;
    create policy meal_app_meals on meal_items for select to meal_app using (true);
    create policy meal_app_achievements on beast_achievements for select to meal_app using (true);
    insert into meal_items values
      ('a', '2026-11-15', 200, 60, 300),
      ('a', '2026-11-18', 99, 11, 25), ('a', '2026-11-19', 18, 5, 21),
      ('a', '2026-11-19', 22, 10, 59), ('a', '2026-11-20', 12, 5, 10),
      ('b', '2026-11-19', 999, 999, 999);
    insert into beast_achievements values
      ('a', '2026-11-18', 90, 10, 20, 99, 11, 25, null, null),
      ('a', '2026-11-19', 150, 60, 250, 151, 61, 255, '2026-11-19T14:00Z', null),
      ('b', '2026-11-19', 900, 900, 900, 999, 999, 999, null, null),
      ('b', '2026-11-20', 900, 900, 900, 999, 999, 999, null, null);
  `);
});

afterAll(() => pg.close());

describe("historical Beast dashboard", () => {
  it("uses current meal snapshots and saved targets independently, with ownership and a selected-day cutoff", async () => {
    const history = await getBeastHistory("a", date, weekEnd);
    expect(history.totals).toEqual({ proteinG: 40, fatG: 15, carbsG: 80 });
    expect(history.achievement).toEqual({
      proteinTarget: 150, fatTarget: 60, carbsTarget: 250, proteinG: 151, fatG: 61, carbsG: 255,
    });
    expect(history.recordedDates.has("2026-11-20")).toBe(true);
    expect(history.achievedDates.has("2026-11-20")).toBe(false);
    expect(history).toMatchObject({ recordStreak: 2, totalRecordDays: 3, pfcStreak: 2 });
    expect(await getBeastHistory("b", date, weekEnd)).toMatchObject({
      totals: { proteinG: 999, fatG: 999, carbsG: 999 }, totalRecordDays: 1, recordStreak: 1, pfcStreak: 1,
    });
  });

  it("shows meals accumulated before Beast without inventing a target or reopening yesterday's streak", async () => {
    expect(await getBeastHistory("a", "2026-11-15", weekEnd)).toMatchObject({
      totals: { proteinG: 200, fatG: 60, carbsG: 300 }, achievement: null, pfcStreak: 0,
    });
    expect(await getBeastHistory("a", "2026-11-16", weekEnd)).toMatchObject({
      recorded: false, recordStreak: 0, totalRecordDays: 1, achievement: null,
    });
  });

  it("recalculates from added, edited, and removed meals without changing the saved achievement or claims", async () => {
    const before = await pg.query("select * from beast_achievements order by user_id, achieved_on");
    await pg.exec("insert into meal_items values ('a','2026-11-19',10,1,4)");
    expect((await getBeastHistory("a", date, weekEnd)).totals.proteinG).toBe(50);
    await pg.exec("update meal_items set protein_g=50 where user_id='a' and eaten_on='2026-11-19' and protein_g=10");
    expect((await getBeastHistory("a", date, weekEnd)).totals.proteinG).toBe(90);
    await pg.exec("delete from meal_items where user_id='a' and eaten_on='2026-11-19'");
    expect(await getBeastHistory("a", date, weekEnd)).toMatchObject({
      recorded: false, recordStreak: 0, pfcStreak: 2, achievement: { proteinG: 151 },
    });
    expect(await pg.query("select * from beast_achievements order by user_id, achieved_on")).toEqual(before);
  });
});
