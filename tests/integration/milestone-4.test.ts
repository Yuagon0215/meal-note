import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const pg = new PGlite();
const userA = "00000000-0000-4000-8000-000000000001";
const userB = "00000000-0000-4000-8000-000000000002";
const rice = "10000000-0000-4000-8000-000000000001";
const egg = "10000000-0000-4000-8000-000000000002";

describe("Milestone 4 fast food logging", () => {
  beforeAll(async () => {
    await pg.exec(`create table users(id uuid primary key);
      create table foods(id uuid primary key, display_name text not null);
      create table meal_items(id uuid primary key, user_id uuid not null references users(id), food_id uuid references foods(id), quantity numeric not null, unit text not null, created_at timestamptz not null);
      create table food_favorites(user_id uuid references users(id) on delete cascade, food_id uuid references foods(id) on delete cascade, created_at timestamptz default now(), primary key(user_id,food_id));
      insert into users values('${userA}'),('${userB}');
      insert into foods values('${rice}','白米'),('${egg}','卵');
      insert into meal_items values
        ('20000000-0000-4000-8000-000000000001','${userA}','${rice}',200,'g','2026-09-08T10:00:00Z'),
        ('20000000-0000-4000-8000-000000000002','${userA}','${rice}',200,'g','2026-09-09T10:00:00Z'),
        ('20000000-0000-4000-8000-000000000003','${userA}','${rice}',150,'g','2026-09-07T10:00:00Z'),
        ('20000000-0000-4000-8000-000000000004','${userA}','${egg}',2,'個','2026-09-06T10:00:00Z'),
        ('20000000-0000-4000-8000-000000000005','${userB}','${egg}',9,'個','2026-09-10T10:00:00Z');`);
  });

  it("persists favorites uniquely per user and supports removal", async () => {
    await pg.query("insert into food_favorites(user_id,food_id) values($1,$2) on conflict do nothing", [userA, rice]);
    await pg.query("insert into food_favorites(user_id,food_id) values($1,$2) on conflict do nothing", [userA, rice]);
    expect((await pg.query<{ count:number }>("select count(*)::int count from food_favorites where user_id=$1", [userA])).rows[0].count).toBe(1);
    expect((await pg.query("select food_id from food_favorites where user_id=$1", [userB])).rows).toHaveLength(0);
    await pg.query("delete from food_favorites where user_id=$1 and food_id=$2", [userA, rice]);
    expect((await pg.query("select food_id from food_favorites where user_id=$1", [userA])).rows).toHaveLength(0);
  });

  it("derives recent foods without duplicate state and isolates users", async () => {
    const rows = await pg.query<{ name:string }>(`select f.display_name name from meal_items mi join foods f on f.id=mi.food_id
      where mi.user_id=$1 group by f.id order by max(mi.created_at) desc`, [userA]);
    expect(rows.rows.map((row)=>row.name)).toEqual(["白米","卵"]);
    expect(rows.rows.map((row)=>row.name)).not.toContain("Bだけの食品");
  });

  it("derives frequent amounts by use count then recency", async () => {
    const rows = await pg.query<{ quantity:number; unit:string }>(`select quantity::float8 quantity, unit from meal_items
      where user_id=$1 and food_id=$2 group by quantity,unit order by count(*) desc,max(created_at) desc limit 3`, [userA,rice]);
    expect(rows.rows).toEqual([{ quantity:200, unit:"g" },{ quantity:150, unit:"g" }]);
    expect(rows.rows.some((row)=>row.quantity===9)).toBe(false);
  });
});
