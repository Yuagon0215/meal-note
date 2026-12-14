import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { FOOD_INDEX_SQL, FOOD_SEARCH_SQL } from "@/lib/repositories/foods";
import { normalizeFoodSearch } from "@/lib/search-normalization";

const pg = new PGlite();
const userA = "00000000-0000-4000-8000-000000000001";
const userB = "00000000-0000-4000-8000-000000000002";
const longMixedName = "E2E長い食品名ABCDEFGHIJKLMNOPQRSTUVWXYZ筋力トレーニング1789113862440857";

function params(query:string, limit=20) {
  const normalized = normalizeFoodSearch(query);
  const escaped = normalized.replace(/[\\%_]/g,"\\$&");
  return [userA, normalized, `${escaped}%`, `%${escaped}%`, limit, false];
}

describe("large food master search", () => {
  beforeAll(async () => {
    await pg.exec(`create table foods(
      id uuid primary key, owner_user_id uuid, source_food_id uuid, source_type text, source_code text,
      source_version text, official_name text, display_name text, category text, food_state text,
      nutrition_basis_quantity numeric, nutrition_basis_unit text, default_unit text, grams_per_unit numeric,
      calories numeric, protein_g numeric, fat_g numeric, carbs_g numeric, is_featured boolean,
      search_priority integer, normalized_display_name text, normalized_official_name text, deleted_at timestamptz);
      create table food_aliases(id uuid primary key, food_id uuid references foods(id), alias text, normalized_alias text);
      create table food_favorites(user_id uuid,food_id uuid,created_at timestamptz default now());
      create table food_hidden_by_user(user_id uuid,food_id uuid,primary key(user_id,food_id));
      create table meal_items(user_id uuid,food_id uuid,quantity numeric,unit text,created_at timestamptz default now());
      create unique index foods_mext_source_unique on foods(source_type,source_version,source_code) where source_type='MEXT';`);
    await pg.exec(`insert into foods(id,owner_user_id,source_type,source_code,source_version,official_name,display_name,
      normalized_display_name,normalized_official_name,nutrition_basis_quantity,nutrition_basis_unit,default_unit,
      calories,protein_g,fat_g,carbs_g,is_featured,search_priority) values
      ('10000000-0000-4000-8000-000000000001',null,'MEXT','001','v','こめ 水稲めし 精白米','白米','白米','こめ 水稲めし 精白米',100,'g','g',100,10,5,20,true,100),
      ('10000000-0000-4000-8000-000000000002',null,'MEXT','002','v','しらたまこ','白玉粉','白玉粉','しらたまこ',100,'g','g',100,10,5,20,false,0),
      ('10000000-0000-4000-8000-000000000003',null,'MEXT','003','v','魚 白身 焼き','焼き白身魚','焼き白身魚','魚 白身 焼き',100,'g','g',100,10,5,20,false,0),
      ('10000000-0000-4000-8000-000000000004','${userA}','USER',null,'v',null,'自分の白米','自分の白米',null,100,'g','g',100,10,5,20,false,0),
      ('10000000-0000-4000-8000-000000000005','${userB}','USER',null,'v',null,'他人の白米','他人の白米',null,100,'g','g',100,10,5,20,false,0),
      ('10000000-0000-4000-8000-000000000006',null,'MEXT','006','v','穀類 こめ 玄米','玄米','玄米','穀類 こめ 玄米',100,'g','g',100,10,5,20,true,90),
      ('10000000-0000-4000-8000-000000000007','${userA}','USER',null,'v',null,'${longMixedName}','${normalizeFoodSearch(longMixedName)}',null,100,'g','g',100,10,5,20,false,0);
      insert into food_aliases values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','ごはん','ごはん');`);
  });

  it("ranks exact display, alias exact, featured, prefix, partial, and official-name matches", async () => {
    expect((await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("白米"))).rows[0].displayName).toBe("白米");
    expect((await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("ごはん"))).rows[0].displayName).toBe("白米");
    const ranked = (await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("白"))).rows.map((row)=>row.displayName);
    expect(ranked.slice(0,2)).toEqual(["白米","白玉粉"]);
    expect(ranked).toContain("自分の白米");
    expect((await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("水稲"))).rows[0].displayName).toBe("白米");
  });

  it("limits results, combines own and common foods, and hides another user's food", async () => {
    const rows = (await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("白米",2))).rows;
    expect(rows).toHaveLength(2);
    const all = (await pg.query<{ displayName:string }>(FOOD_SEARCH_SQL,params("白米"))).rows.map((row)=>row.displayName);
    expect(all).toContain("自分の白米");
    expect(all).not.toContain("他人の白米");
  });

  it("finds an exact long mixed Japanese and ASCII user-food name without truncation", async () => {
    expect(normalizeFoodSearch(longMixedName)).toHaveLength(longMixedName.length);
    const rows = await pg.query<{ displayName:string; ownerUserId:string }>(FOOD_SEARCH_SQL,params(longMixedName));
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]).toMatchObject({ displayName:longMixedName, ownerUserId:userA });
  });

  it("builds a private client index with common and own foods only", async () => {
    const rows = await pg.query<{ displayName:string; normalizedAliases:string[] }>(FOOD_INDEX_SQL,[userA,false]);
    const names = rows.rows.map((row)=>row.displayName);
    expect(names).toContain("自分の白米");
    expect(names).toContain("白米");
    expect(names).not.toContain("他人の白米");
    expect(rows.rows.find((row)=>row.displayName==="白米")?.normalizedAliases).toContain("ごはん");
  });

  it("prevents duplicate source/version/code and supports idempotent upsert", async () => {
    await pg.exec(`insert into foods(id,source_type,source_code,source_version,display_name,normalized_display_name,
      nutrition_basis_quantity,nutrition_basis_unit,default_unit,calories,protein_g,fat_g,carbs_g,is_featured,search_priority)
      values('30000000-0000-4000-8000-000000000001','MEXT','999','v','初回','初回',100,'g','g',1,1,1,1,false,0)
      on conflict(source_type,source_version,source_code) where source_type='MEXT' do update set display_name=excluded.display_name;
      insert into foods(id,source_type,source_code,source_version,display_name,normalized_display_name,
      nutrition_basis_quantity,nutrition_basis_unit,default_unit,calories,protein_g,fat_g,carbs_g,is_featured,search_priority)
      values('30000000-0000-4000-8000-000000000002','MEXT','999','v','再取込','再取込',100,'g','g',2,2,2,2,false,0)
      on conflict(source_type,source_version,source_code) where source_type='MEXT' do update set display_name=excluded.display_name;`);
    const rows = await pg.query<{ displayName:string }>(`select display_name "displayName" from foods where source_code='999' and source_version='v'`);
    expect(rows.rows).toEqual([{ displayName:"再取込" }]);
  });
});
