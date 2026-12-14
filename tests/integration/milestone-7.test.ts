import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { DAILY_CORE_SQL } from "@/lib/repositories/daily-bundle";

const pg = new PGlite();
const userA = "00000000-0000-4000-8000-000000000001";
const userB = "00000000-0000-4000-8000-000000000002";

describe("Milestone 7 daily summary data", () => {
  beforeAll(async () => pg.exec(`create table users(id uuid primary key); insert into users values('${userA}'),('${userB}');
    create table foods(id uuid primary key,calories numeric); insert into foods values('10000000-0000-4000-8000-000000000001',999);
    create table meal_items(id uuid primary key default gen_random_uuid(),user_id uuid,eaten_on date,meal_type text,food_name_snapshot text,food_snapshot jsonb,quantity numeric,unit text,calories numeric,protein_g numeric,fat_g numeric,carbs_g numeric,created_at timestamptz default now());
    create table meal_photos(user_id uuid,eaten_on date,meal_type text,object_path text,mime_type text,byte_size integer,width integer,height integer);
    create table daily_weights(user_id uuid,recorded_on date,weight_kg numeric);
    insert into meal_items(user_id,eaten_on,meal_type,food_name_snapshot,food_snapshot,quantity,unit,calories,protein_g,fat_g,carbs_g) values
      ('${userA}','2026-09-11','breakfast','履歴の白米','{"schemaVersion":1,"calories":100}',200,'g',200,10,2,40),
      ('${userA}','2026-09-11','dinner','非常に長い名称のテスト食品です非常に長い名称のテスト食品です', '{"schemaVersion":1,"calories":80}',1,'個',80,8,4,6),
      ('${userB}','2026-09-11','lunch','Bだけの食品','{"schemaVersion":1,"calories":777}',1,'個',777,77,7,70);
    insert into meal_photos values('${userA}','2026-09-11','breakfast','users/a/photo.webp','image/webp',500,800,600),('${userB}','2026-09-11','lunch','users/b/photo.webp','image/webp',400,640,480);
    insert into daily_weights values('${userA}','2026-09-11',71.8),('${userB}','2026-09-11',82.5);`));

  it("builds the selected day from historical saved values rather than current food master", async () => {
    const rows = await pg.query<{ name: string; calories: number }>(`select food_name_snapshot name,calories::float8 calories from meal_items where user_id=$1 and eaten_on=$2 order by created_at`, [userA, "2026-09-11"]);
    expect(rows.rows).toEqual([{ name: "履歴の白米", calories: 200 }, { name: "非常に長い名称のテスト食品です非常に長い名称のテスト食品です", calories: 80 }]);
    expect(rows.rows[0].calories).not.toBe(999);
  });

  it("fetches meals, photo metadata, and weight with ownership filters", async () => {
    const meals = await pg.query(`select * from meal_items where user_id=$1 and eaten_on=$2`, [userA, "2026-09-11"]);
    const photos = await pg.query<{ object_path: string }>(`select object_path from meal_photos where user_id=$1 and eaten_on=$2`, [userA, "2026-09-11"]);
    const weight = await pg.query<{ weight_kg: number }>(`select weight_kg::float8 weight_kg from daily_weights where user_id=$1 and recorded_on=$2`, [userA, "2026-09-11"]);
    expect(meals.rows).toHaveLength(2);
    expect(JSON.stringify(meals.rows)).not.toContain("Bだけの食品");
    expect(photos.rows).toEqual([{ object_path: "users/a/photo.webp" }]);
    expect(weight.rows).toEqual([{ weight_kg: 71.8 }]);
  });

  it("returns the summary core in one statement without crossing users", async () => {
    const result = await pg.query<{items:Array<{foodName:string}>;previousItems:unknown[];photos:Array<{objectPath:string}>;dailyWeight:{weightKg:number}}>(DAILY_CORE_SQL,[userA,"2026-09-11",false,"2026-09-10"]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].items.map((item)=>item.foodName)).toEqual(["履歴の白米","非常に長い名称のテスト食品です非常に長い名称のテスト食品です"]);
    expect(result.rows[0].previousItems).toEqual([]);
    expect(result.rows[0].photos).toEqual([expect.objectContaining({objectPath:"users/a/photo.webp"})]);
    expect(result.rows[0].dailyWeight).toEqual({weightKg:71.8});
    expect(JSON.stringify(result.rows[0])).not.toContain("Bだけの食品");
  });
});
