import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { COPY_PREVIOUS_MEAL_SQL } from "@/lib/repositories/meals";

const pg = new PGlite();
const a="00000000-0000-4000-8000-000000000001", b="00000000-0000-4000-8000-000000000002", food="10000000-0000-4000-8000-000000000001";
const requestA="20000000-0000-4000-8000-000000000001",requestB="20000000-0000-4000-8000-000000000002",requestC="20000000-0000-4000-8000-000000000003",requestD="20000000-0000-4000-8000-000000000004";
const snapshot={schemaVersion:1,foodName:"白米",sourceType:"MEXT",sourceCode:"1",sourceVersion:"2023",basisQuantity:100,basisUnit:"g",defaultUnit:"g",gramsPerUnit:null,calories:156,proteinG:2.5,fatG:.3,carbsG:37.1};

describe("Milestone 5 copy and templates",()=>{
  beforeAll(async()=>pg.exec(`create table users(id uuid primary key); create table foods(id uuid primary key); insert into users values('${a}'),('${b}'); insert into foods values('${food}');
    create table meal_copy_operations(id uuid unique default gen_random_uuid(),user_id uuid,source_date date,target_date date,meal_type text,legacy_blocked boolean default false,created_at timestamptz default now(),primary key(user_id,source_date,target_date,meal_type));
    create table meal_copy_requests(user_id uuid,request_id uuid,source_date date,target_date date,meal_type text,created_at timestamptz default now(),primary key(user_id,request_id));
    create table meal_items(id uuid primary key default gen_random_uuid(),user_id uuid,eaten_on date,meal_type text,food_id uuid,food_name_snapshot text,food_snapshot jsonb,quantity numeric,unit text,weight_g numeric,calories numeric,protein_g numeric,fat_g numeric,carbs_g numeric,copy_operation_id uuid references meal_copy_operations(id) on delete set null,created_at timestamptz default now());
    create table meal_templates(id uuid primary key default gen_random_uuid(),user_id uuid,name text,created_at timestamptz default now(),updated_at timestamptz default now());
    create table meal_template_items(id uuid primary key default gen_random_uuid(),template_id uuid references meal_templates(id) on delete cascade,food_id uuid,food_name_snapshot text,food_snapshot jsonb,quantity numeric,unit text,sort_order int);
    insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) values('${a}','2026-09-08','breakfast','${food}','白米','${JSON.stringify(snapshot)}',200,'g',200,312,5,.6,74.2);`));
  it("copies a previous meal as an independent snapshot",async()=>{await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) select $1,'2026-09-09',meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g from meal_items where user_id=$1 and eaten_on='2026-09-08'`,[a]); await pg.query(`update meal_items set food_snapshot=jsonb_set(food_snapshot,'{calories}','999') where eaten_on='2026-09-08'`); const r=await pg.query<{calories:number}>(`select (food_snapshot->>'calories')::float8 calories from meal_items where eaten_on='2026-09-09'`); expect(r.rows[0].calories).toBe(156)});
  it("copies every item once, stays independent, and remains owner-scoped",async()=>{
    await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) values
      ($1,'2026-09-06','lunch',$3,'白米',$4,100,'g',100,156,2.5,.3,37.1),
      ($1,'2026-09-06','lunch',$3,'白米',$4,200,'g',200,312,5,.6,74.2),
      ($2,'2026-09-06','lunch',$3,'Bの白米',$4,999,'g',999,999,9,9,9),
      ($1,'2026-09-07','lunch',$3,'今日の既存食品',$4,50,'g',50,78,1.25,.15,18.55)`,[a,b,food,JSON.stringify(snapshot)]);
    const copied=await pg.query<{id:string}>(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-06","2026-09-07","lunch","2026-09-07",requestA]);
    expect(copied.rows).toHaveLength(2);
    expect((await pg.query(`select id from meal_items where user_id=$1 and eaten_on='2026-09-07'`,[b])).rows).toHaveLength(0);
    await pg.query(`update meal_items set quantity=250 where id=$1 and user_id=$2`,[copied.rows[0].id,a]);
    expect((await pg.query<{quantity:number}>(`select quantity::float8 quantity from meal_items where user_id=$1 and eaten_on='2026-09-06' and meal_type='lunch' order by quantity limit 1`,[a])).rows[0].quantity).toBe(100);
    const repeated=await pg.query(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-06","2026-09-07","lunch","2026-09-07",requestA]);
    expect(repeated.rows).toHaveLength(0);
    expect((await pg.query(`select id from meal_items where user_id=$1 and eaten_on='2026-09-07' and meal_type='lunch'`,[a])).rows).toHaveLength(3);
  });
  it("allows a new request only after every row from the previous copy batch is deleted",async()=>{
    await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) values
      ($1,'2026-09-11','breakfast',$2,'卵',$3,100,'g',100,156,2.5,.3,37.1),
      ($1,'2026-09-11','breakfast',$2,'白米',$3,200,'g',200,312,5,.6,74.2),
      ($1,'2026-09-11','breakfast',$2,'鶏肉',$3,50,'g',50,78,1.25,.15,18.55),
      ($1,'2026-09-12','breakfast',$2,'今日の既存食品',$3,10,'g',10,15.6,.25,.03,3.71)`,[a,food,JSON.stringify(snapshot)]);
    const first=await pg.query<{id:string}>(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-11","2026-09-12","breakfast","2026-09-12",requestB]);
    expect(first.rows).toHaveLength(3);
    const operation=(await pg.query<{id:string}>(`select id from meal_copy_operations where user_id=$1 and source_date='2026-09-11' and target_date='2026-09-12' and meal_type='breakfast'`,[a])).rows[0].id;
    await pg.query(`delete from meal_items where id=$1`,[first.rows[0].id]);
    const partialRetry=await pg.query(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-11","2026-09-12","breakfast","2026-09-12",requestC]);
    expect(partialRetry.rows).toHaveLength(0);
    expect((await pg.query(`select request_id from meal_copy_requests where user_id=$1 and request_id=$2`,[a,requestC])).rows).toHaveLength(0);
    await pg.query(`delete from meal_items where copy_operation_id=$1`,[operation]);
    const copiedAgain=await pg.query<{id:string}>(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-11","2026-09-12","breakfast","2026-09-12",requestD]);
    expect(copiedAgain.rows).toHaveLength(3);
    const exactRetry=await pg.query(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-11","2026-09-12","breakfast","2026-09-12",requestD]);
    expect(exactRetry.rows).toHaveLength(0);
    expect((await pg.query(`select request_id from meal_copy_requests where user_id=$1 and request_id=$2`,[a,requestD])).rows).toHaveLength(1);
    const copiedTotal=await pg.query<{calories:number}>(`select sum(calories)::float8 calories from meal_items where id=any($1::uuid[])`,[copiedAgain.rows.map(row=>row.id)]);
    expect(copiedTotal.rows[0].calories).toBe(546);
    expect((await pg.query(`select id from meal_items where user_id=$1 and eaten_on='2026-09-12' and food_name_snapshot='今日の既存食品'`,[a])).rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_items where user_id=$1 and eaten_on='2026-09-11' and meal_type='breakfast'`,[a])).rows).toHaveLength(3);
    expect((await pg.query(COPY_PREVIOUS_MEAL_SQL,[b,"2026-09-11","2026-09-12","breakfast","2026-09-12","20000000-0000-4000-8000-000000000005"])).rows).toHaveLength(0);
  });
  it("backfills legacy copy rows without claiming unrelated destination foods",async()=>{
    await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g,created_at) values
      ($1,'2026-09-13','dinner',$2,'昨日の食品',$3,100,'g',100,156,2.5,.3,37.1,'2026-09-14T01:00:00Z'),
      ($1,'2026-09-14','dinner',$2,'昨日からコピー済み',$3,100,'g',100,156,2.5,.3,37.1,'2026-09-14T02:00:00Z'),
      ($1,'2026-09-14','dinner',$2,'元からある食品',$3,50,'g',50,78,1.25,.15,18.55,'2026-09-14T02:00:01Z')`,[a,food,JSON.stringify(snapshot)]);
    const operation=await pg.query<{id:string}>(`insert into meal_copy_operations(user_id,source_date,target_date,meal_type,created_at,legacy_blocked) values($1,'2026-09-13','2026-09-14','dinner','2026-09-14T02:00:00Z',true) returning id`,[a]);
    await pg.query(`update meal_items i set copy_operation_id=o.id from meal_copy_operations o where i.user_id=o.user_id and i.eaten_on=o.target_date and i.meal_type=o.meal_type and i.created_at=o.created_at and i.copy_operation_id is null`);
    await pg.query(`update meal_copy_operations o set legacy_blocked=not exists(select 1 from meal_items i where i.copy_operation_id=o.id) and exists(select 1 from meal_items i where i.user_id=o.user_id and i.eaten_on=o.target_date and i.meal_type=o.meal_type)`);
    expect((await pg.query(`select id from meal_items where copy_operation_id=$1`,[operation.rows[0].id])).rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_items where food_name_snapshot='元からある食品' and copy_operation_id is null`)).rows).toHaveLength(1);
    await pg.query(`delete from meal_items where copy_operation_id=$1`,[operation.rows[0].id]);
    const recopied=await pg.query(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-13","2026-09-14","dinner","2026-09-14","20000000-0000-4000-8000-000000000007"]);
    expect(recopied.rows).toHaveLength(1);
    expect((await pg.query(`select id from meal_items where user_id=$1 and eaten_on='2026-09-14' and meal_type='dinner'`,[a])).rows).toHaveLength(2);
  });
  it("keeps templates private and applies their snapshot",async()=>{const t=await pg.query<{id:string}>(`insert into meal_templates(user_id,name) values($1,'いつもの朝食') returning id`,[a]); await pg.query(`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order) values($1,$2,'白米',$3,200,'g',0)`,[t.rows[0].id,food,JSON.stringify(snapshot)]); expect((await pg.query(`select * from meal_templates where id=$1 and user_id=$2`,[t.rows[0].id,b])).rows).toHaveLength(0); const applied=await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) select $1,'2026-09-10','lunch',i.food_id,i.food_name_snapshot,i.food_snapshot,i.quantity,i.unit,200,312,5,.6,74.2 from meal_templates t join meal_template_items i on i.template_id=t.id where t.id=$2 and t.user_id=$1 returning id`,[a,t.rows[0].id]); expect(applied.rows).toHaveLength(1)});
  it("rejects future writes and detects duplicate target meals",async()=>{const duplicate=await pg.query(`select 1 from meal_items where user_id=$1 and eaten_on='2026-09-09' and meal_type='breakfast'`,[a]); expect(duplicate.rows).toHaveLength(1); const future=await pg.query(COPY_PREVIOUS_MEAL_SQL,[a,"2026-09-08","2026-09-09","breakfast","2026-09-08","20000000-0000-4000-8000-000000000006"]); expect(future.rows).toHaveLength(0); expect((await pg.query(`select 1 from meal_copy_operations where user_id=$1 and target_date='2026-09-09'`,[a])).rows).toHaveLength(0)})

  it("edits template contents without changing meals already applied",async()=>{
    const template=await pg.query<{id:string}>(`insert into meal_templates(user_id,name) values($1,'編集確認') returning id`,[a]);
    const item=await pg.query<{id:string}>(`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order) values($1,$2,'白米',$3,200,'g',0) returning id`,[template.rows[0].id,food,JSON.stringify(snapshot)]);
    await pg.query(`insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g) values($1,'2026-09-10','other',$2,'白米',$3,200,'g',200,312,5,.6,74.2)`,[a,food,JSON.stringify(snapshot)]);
    await pg.query(`update meal_template_items i set quantity=250 from meal_templates t where i.id=$1 and t.id=i.template_id and t.user_id=$2`,[item.rows[0].id,a]);
    expect((await pg.query<{quantity:number}>(`select quantity::float8 quantity from meal_items where user_id=$1 and eaten_on='2026-09-10' and meal_type='other'`,[a])).rows[0].quantity).toBe(200);
    expect((await pg.query<{quantity:number}>(`select quantity::float8 quantity from meal_template_items where id=$1`,[item.rows[0].id])).rows[0].quantity).toBe(250);
    const blocked=await pg.query(`update meal_template_items i set quantity=999 from meal_templates t where i.id=$1 and t.id=i.template_id and t.user_id=$2 returning i.id`,[item.rows[0].id,b]);
    expect(blocked.rows).toHaveLength(0);
    await pg.query(`delete from meal_template_items i using meal_templates t where i.id=$1 and t.id=i.template_id and t.user_id=$2`,[item.rows[0].id,a]);
    expect((await pg.query(`select id from meal_template_items where id=$1`,[item.rows[0].id])).rows).toHaveLength(0);
  });
});
