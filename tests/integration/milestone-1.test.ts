import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSessionToken, hashSessionToken } from "@/lib/auth/session-token";
import { nutritionFromSnapshot } from "@/lib/meal-snapshot";
import type { FoodSnapshotV1 } from "@/types/food-snapshot";

const pg = new PGlite();
type IdRow = { id: string };

describe("Milestone 1 database acceptance", () => {
  beforeAll(async () => {
    const migration = await readFile(resolve("supabase/migrations/202609090001_milestone_1.sql"), "utf8");
    await pg.exec(migration.replace("create extension if not exists pgcrypto;", ""));
  });

  it("supports signup, hashed password and hashed persistent session", async () => {
    const passwordHash = await hashPassword("very-secure-passphrase");
    const user = await pg.query<IdRow>(`insert into users (username, normalized_username, password_hash)
      values ('TestUser', 'testuser', $1) returning id`, [passwordHash]);
    expect(await verifyPassword(passwordHash, "very-secure-passphrase")).toBe(true);
    await expect(pg.query(`insert into users (username, normalized_username, password_hash) values ('testuser','testuser','x')`)).rejects.toThrow();
    const raw = createSessionToken();
    const digest = hashSessionToken(raw);
    await pg.query(`insert into sessions (user_id, token_hash, idle_expires_at, absolute_expires_at)
      values ($1, $2, now() + interval '30 days', now() + interval '180 days')`, [user.rows[0].id, digest]);
    const found = await pg.query<{ count: number }>(`select count(*)::int as count from sessions where token_hash=$1 and revoked_at is null`, [digest]);
    expect(found.rows[0].count).toBe(1);
  });

  it("creates, reloads, edits and deletes a meal with historical values", async () => {
    const users = await pg.query<IdRow>(`select id from users where normalized_username='testuser'`);
    const userId = users.rows[0].id;
    const food = await pg.query<IdRow>(`insert into foods (owner_user_id, source_type, display_name,
      nutrition_basis_quantity, nutrition_basis_unit, default_unit, calories, protein_g, fat_g, carbs_g)
      values ($1,'USER','テスト食品A',100,'g','g',100,10,5,20) returning id`, [userId]);
    const snapshot: FoodSnapshotV1 = { schemaVersion:1, foodName:"テスト食品A", sourceType:"USER", sourceCode:null,
      sourceVersion:null, basisQuantity:100, basisUnit:"g", defaultUnit:"g", gramsPerUnit:null,
      calories:100, proteinG:10, fatG:5, carbsG:20 };
    const doubled = nutritionFromSnapshot(snapshot, 200, "g");
    const meal = await pg.query<IdRow>(`insert into meal_items (user_id,eaten_on,meal_type,food_id,food_name_snapshot,
      food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g)
      values ($1,current_date,'breakfast',$2,'テスト食品A',$3,200,'g',200,$4,$5,$6,$7) returning id`,
      [userId, food.rows[0].id, JSON.stringify(snapshot), doubled.nutrition.calories, doubled.nutrition.proteinG, doubled.nutrition.fatG, doubled.nutrition.carbsG]);
    const reloaded = await pg.query<{ calories:number; protein:number; fat:number; carbs:number }>(`select calories::float8 calories, protein_g::float8 protein, fat_g::float8 fat, carbs_g::float8 carbs from meal_items where id=$1`, [meal.rows[0].id]);
    expect(reloaded.rows[0]).toMatchObject({ calories:200, protein:20, fat:10, carbs:40 });

    await pg.query(`update foods set calories=999, protein_g=99 where id=$1`, [food.rows[0].id]);
    const tripled = nutritionFromSnapshot(snapshot, 300, "g").nutrition;
    await pg.query(`update meal_items set quantity=300,weight_g=300,calories=$2,protein_g=$3,fat_g=$4,carbs_g=$5 where id=$1 and user_id=$6`, [meal.rows[0].id,tripled.calories,tripled.proteinG,tripled.fatG,tripled.carbsG,userId]);
    const preserved = await pg.query<{ calories:number; protein:number }>(`select calories::float8 calories,protein_g::float8 protein from meal_items where id=$1`, [meal.rows[0].id]);
    expect(preserved.rows[0]).toEqual({ calories:300, protein:30 });
    await pg.query(`delete from meal_items where id=$1 and user_id=$2`, [meal.rows[0].id,userId]);
    const remaining = await pg.query<{ count:number }>(`select count(*)::int count from meal_items where id=$1`, [meal.rows[0].id]);
    expect(remaining.rows[0].count).toBe(0);
  });

  it("isolates ownership and keeps snapshots after hard-deleting foods", async () => {
    const a = (await pg.query<IdRow>(`select id from users where normalized_username='testuser'`)).rows[0].id;
    const b = (await pg.query<IdRow>(`insert into users(username,normalized_username,password_hash) values('UserB','userb','x') returning id`)).rows[0].id;
    const food = (await pg.query<IdRow>(`insert into foods(owner_user_id,source_type,display_name,nutrition_basis_quantity,nutrition_basis_unit,default_unit,calories,protein_g,fat_g,carbs_g)
      values($1,'USER','Aだけの食品',100,'g','g',100,1,2,3) returning id`, [a])).rows[0].id;
    const hidden = await pg.query<{ count:number }>(`select count(*)::int count from foods where id=$1 and (owner_user_id is null or owner_user_id=$2)`, [food,b]);
    expect(hidden.rows[0].count).toBe(0);
    const snapshot = { schemaVersion:1, foodName:"Aだけの食品", basisQuantity:100, basisUnit:"g", calories:100 };
    const meal = (await pg.query<IdRow>(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g)
      values($1,current_date,'lunch',$2,'Aだけの食品',$3,100,'g',100,100,1,2,3) returning id`, [a,food,JSON.stringify(snapshot)])).rows[0].id;
    await pg.query(`delete from foods where id=$1`, [food]);
    const kept = await pg.query<{ foodId:string|null; name:string }>(`select food_id as "foodId",food_name_snapshot as name from meal_items where id=$1`, [meal]);
    expect(kept.rows[0]).toEqual({ foodId:null, name:"Aだけの食品" });
    const forbiddenDelete = await pg.query(`delete from meal_items where id=$1 and user_id=$2 returning id`, [meal,b]);
    expect(forbiddenDelete.rows).toHaveLength(0);
  });
});
