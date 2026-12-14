import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { isIsoDate, monthBounds } from "@/lib/date";

const pg = new PGlite();
let userA = "";
let userB = "";

const snapshot = JSON.stringify({ schemaVersion: 1, foodName: "過去日食品", sourceType: "USER", sourceCode: null,
  sourceVersion: null, basisQuantity: 100, basisUnit: "g", defaultUnit: "g", gramsPerUnit: null,
  calories: 100, proteinG: 10, fatG: 5, carbsG: 20 });

async function addItem(userId: string, date: string, name = "過去日食品") {
  return pg.query<{ id: string }>(`insert into meal_items (user_id,eaten_on,meal_type,food_name_snapshot,food_snapshot,
    quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) values ($1,$2,'breakfast',$3,$4,100,'g',100,100,10,5,20) returning id`,
  [userId, date, name, snapshot]);
}

describe("Milestone 3 date-scoped meal persistence", () => {
  beforeAll(async () => {
    const migration = await readFile(resolve("supabase/migrations/202609090001_milestone_1.sql"), "utf8");
    await pg.exec(migration.replace("create extension if not exists pgcrypto;", ""));
    const a = await pg.query<{ id: string }>("insert into users(username,normalized_username,password_hash) values ('CalendarA','calendara','x') returning id");
    const b = await pg.query<{ id: string }>("insert into users(username,normalized_username,password_hash) values ('CalendarB','calendarb','x') returning id");
    userA = a.rows[0].id;
    userB = b.rows[0].id;
  });

  it("creates and retrieves only the selected past date", async () => {
    await addItem(userA, "2026-08-20");
    const selected = await pg.query<{ eaten_on: string }>("select eaten_on::text from meal_items where user_id=$1 and eaten_on=$2", [userA, "2026-08-20"]);
    const other = await pg.query("select id from meal_items where user_id=$1 and eaten_on=$2", [userA, "2026-08-21"]);
    expect(selected.rows).toHaveLength(1);
    expect(other.rows).toHaveLength(0);
  });

  it("edits a past-date meal under ownership scope", async () => {
    const item = await addItem(userA, "2026-08-21");
    await pg.query("update meal_items set quantity=200, calories=200 where id=$1 and user_id=$2", [item.rows[0].id, userA]);
    const result = await pg.query<{ quantity: number; calories: number }>("select quantity::float8 quantity, calories::float8 calories from meal_items where id=$1", [item.rows[0].id]);
    expect(result.rows[0]).toEqual({ quantity: 200, calories: 200 });
  });

  it("deletes a past-date meal under ownership scope", async () => {
    const item = await addItem(userA, "2026-08-22");
    await pg.query("delete from meal_items where id=$1 and user_id=$2", [item.rows[0].id, userA]);
    expect((await pg.query("select id from meal_items where id=$1", [item.rows[0].id])).rows).toHaveLength(0);
  });

  it("isolates the same date between user A and user B", async () => {
    const itemA = await addItem(userA, "2026-08-23", "Aだけの食品");
    await addItem(userB, "2026-08-23", "Bだけの食品");
    const rows = await pg.query<{ food_name_snapshot: string }>("select food_name_snapshot from meal_items where user_id=$1 and eaten_on=$2", [userA, "2026-08-23"]);
    expect(rows.rows.map((row) => row.food_name_snapshot)).toContain("Aだけの食品");
    expect(rows.rows.map((row) => row.food_name_snapshot)).not.toContain("Bだけの食品");
    const forbiddenUpdate = await pg.query("update meal_items set quantity=999 where id=$1 and user_id=$2 returning id", [itemA.rows[0].id, userB]);
    const forbiddenDelete = await pg.query("delete from meal_items where id=$1 and user_id=$2 returning id", [itemA.rows[0].id, userB]);
    expect(forbiddenUpdate.rows).toHaveLength(0);
    expect(forbiddenDelete.rows).toHaveLength(0);
  });

  it("gets one distinct indicator set for the requested month", async () => {
    await addItem(userA, "2026-08-24");
    await addItem(userA, "2026-08-24", "同日の別食品");
    await addItem(userA, "2026-09-01");
    const { start, endExclusive } = monthBounds("2026-08");
    const rows = await pg.query<{ date: string }>("select distinct eaten_on::text date from meal_items where user_id=$1 and eaten_on >= $2 and eaten_on < $3 order by date", [userA, start, endExclusive]);
    expect(rows.rows.filter((row) => row.date === "2026-08-24")).toHaveLength(1);
    expect(rows.rows.some((row) => row.date === "2026-09-01")).toBe(false);
  });

  it("rejects invalid route date values before a database query", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("not-a-date")).toBe(false);
  });

  it("rejects future writes in the repository-style database predicate", async () => {
    const result = await pg.query<{ id: string }>(`insert into meal_items (user_id,eaten_on,meal_type,food_name_snapshot,food_snapshot,
      quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g)
      select $1,$2,'breakfast','未来食品',$3,100,'g',100,100,10,5,20 where $2::date <= $4::date returning id`,
    [userA, "2026-09-10", snapshot, "2026-09-09"]);
    expect(result.rows).toHaveLength(0);
  });
});
