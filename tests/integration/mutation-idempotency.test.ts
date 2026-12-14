import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const pg = new PGlite();
const userId = "10000000-0000-4000-8000-000000000001";
const foodId = "20000000-0000-4000-8000-000000000001";

beforeAll(async () => {
  await pg.exec(`
    create table foods (
      id uuid primary key default gen_random_uuid(),
      owner_user_id uuid,
      creation_request_id uuid,
      display_name text not null,
      basis_quantity numeric,
      basis_unit text,
      calories numeric
    );
    create unique index foods_owner_creation_request_unique
      on foods(owner_user_id, creation_request_id)
      where owner_user_id is not null and creation_request_id is not null;

    create table meal_items (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null,
      creation_request_id uuid,
      food_id uuid not null,
      eaten_on date,
      meal_type text,
      quantity numeric,
      unit text,
      calories numeric
    );
    create unique index meal_items_user_creation_request_unique
      on meal_items(user_id, creation_request_id)
      where creation_request_id is not null;
  `);
});

afterAll(async () => pg.close());

describe("mutation request idempotency", () => {
  it("deduplicates one food form submission but permits a later intentional creation", async () => {
    const requestId = "30000000-0000-4000-8000-000000000001";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await pg.query(`insert into foods(owner_user_id, creation_request_id, display_name)
        values($1,$2,'同じ食品') on conflict (owner_user_id, creation_request_id)
        where owner_user_id is not null and creation_request_id is not null do nothing`, [userId, requestId]);
    }
    await pg.query(`insert into foods(owner_user_id, creation_request_id, display_name) values($1,$2,'同じ食品')`,
      [userId, "30000000-0000-4000-8000-000000000002"]);
    const result = await pg.query<{ count: number }>("select count(*)::int as count from foods");
    expect(result.rows[0].count).toBe(2);
  });

  it("deduplicates one meal form submission but permits a later intentional add", async () => {
    const requestId = "40000000-0000-4000-8000-000000000001";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await pg.query(`insert into meal_items(user_id, creation_request_id, food_id)
        values($1,$2,$3) on conflict (user_id, creation_request_id)
        where creation_request_id is not null do nothing`, [userId, requestId, foodId]);
    }
    await pg.query(`insert into meal_items(user_id, creation_request_id, food_id) values($1,$2,$3)`,
      [userId, "40000000-0000-4000-8000-000000000002", foodId]);
    const result = await pg.query<{ count: number }>("select count(*)::int as count from meal_items");
    expect(result.rows[0].count).toBe(2);
  });

  it("creates an inline food and meal atomically and deduplicates a retried request",async()=>{
    const requestId="50000000-0000-4000-8000-000000000001";
    const run=()=>pg.transaction(async(tx)=>{
      const foods=await tx.query<{id:string}>(`insert into foods(owner_user_id,creation_request_id,display_name,basis_quantity,basis_unit,calories)
        values($1,$2,'プロテインバー',1,'本',200)
        on conflict(owner_user_id,creation_request_id) where owner_user_id is not null and creation_request_id is not null
        do update set creation_request_id=excluded.creation_request_id returning id`,[userId,requestId]);
      await tx.query(`insert into meal_items(user_id,creation_request_id,food_id,eaten_on,meal_type,quantity,unit,calories)
        values($1,$2,$3,'2026-09-20','lunch',1,'本',200)
        on conflict(user_id,creation_request_id) where creation_request_id is not null do nothing`,[userId,requestId,foods.rows[0].id]);
    });
    await run(); await run();
    expect((await pg.query(`select id from foods where owner_user_id=$1 and creation_request_id=$2`,[userId,requestId])).rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_items where user_id=$1 and creation_request_id=$2`,[userId,requestId])).rows).toHaveLength(1);
  });

  it("rolls back the food when the meal half of an inline transaction fails",async()=>{
    const requestId="50000000-0000-4000-8000-000000000002";
    await expect(pg.transaction(async(tx)=>{
      await tx.query(`insert into foods(owner_user_id,creation_request_id,display_name) values($1,$2,'rollback food')`,[userId,requestId]);
      await tx.query(`insert into meal_items(user_id,creation_request_id,food_id) values($1,$2,null)`,[userId,requestId]);
    })).rejects.toThrow();
    expect((await pg.query(`select id from foods where owner_user_id=$1 and creation_request_id=$2`,[userId,requestId])).rows).toHaveLength(0);
  });
});
