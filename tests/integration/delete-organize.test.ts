import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const pg=new PGlite();
const userA="00000000-0000-4000-8000-000000000001",userB="00000000-0000-4000-8000-000000000002";
const customA="10000000-0000-4000-8000-000000000001",customB="10000000-0000-4000-8000-000000000002",mext="10000000-0000-4000-8000-000000000003",other="10000000-0000-4000-8000-000000000004";
const snapshot={schemaVersion:1,foodName:"削除対象",sourceType:"USER",sourceCode:null,sourceVersion:null,basisQuantity:1,basisUnit:"個",defaultUnit:"個",gramsPerUnit:null,calories:70,proteinG:6,fatG:5,carbsG:.2};

describe("food and template deletion",()=>{
  beforeAll(async()=>pg.exec(`
    create table users(id uuid primary key);
    create table foods(id uuid primary key,owner_user_id uuid,source_type text,display_name text,deleted_at timestamptz);
    create table food_favorites(user_id uuid,food_id uuid,primary key(user_id,food_id));
    create table meal_items(id uuid primary key default gen_random_uuid(),user_id uuid,food_id uuid,food_name_snapshot text,food_snapshot jsonb,calories numeric,protein_g numeric,fat_g numeric,carbs_g numeric);
    create table meal_templates(id uuid primary key default gen_random_uuid(),user_id uuid,name text);
    create table meal_template_items(id uuid primary key default gen_random_uuid(),template_id uuid references meal_templates(id) on delete cascade,food_id uuid,food_name_snapshot text,food_snapshot jsonb);
    insert into users values('${userA}'),('${userB}');
    insert into foods values('${customA}','${userA}','USER','削除対象',null),('${customB}','${userB}','USER','B食品',null),('${mext}',null,'MEXT','文科省食品',null),('${other}','${userA}','USER','残す食品',null);
    insert into food_favorites values('${userA}','${customA}');
    insert into meal_items(user_id,food_id,food_name_snapshot,food_snapshot,calories,protein_g,fat_g,carbs_g) values('${userA}','${customA}','削除対象','${JSON.stringify(snapshot)}',140,12,10,.4);
  `));

  it("deletes only an owned template definition",async()=>{
    const own=await pg.query<{id:string}>(`insert into meal_templates(user_id,name) values($1,'削除template') returning id`,[userA]);
    const foreign=await pg.query<{id:string}>(`insert into meal_templates(user_id,name) values($1,'B template') returning id`,[userB]);
    await pg.query(`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot) values($1,$3,'残す食品',$4),($2,$3,'残す食品',$4)`,[own.rows[0].id,foreign.rows[0].id,other,JSON.stringify(snapshot)]);
    expect((await pg.query(`delete from meal_templates where id=$1 and user_id=$2 returning id`,[foreign.rows[0].id,userA])).rows).toHaveLength(0);
    expect((await pg.query(`delete from meal_templates where id=$1 and user_id=$2 returning id`,[own.rows[0].id,userA])).rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_template_items where template_id=$1`,[own.rows[0].id])).rows).toHaveLength(0);
    expect((await pg.query(`select id from meal_templates where id=$1`,[foreign.rows[0].id])).rows).toHaveLength(1);
    expect((await pg.query(`select id from foods where id=$1`,[other])).rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_items where user_id=$1`,[userA])).rows).toHaveLength(1);
  });
});
