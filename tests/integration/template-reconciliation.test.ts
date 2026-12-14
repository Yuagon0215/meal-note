import { beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { APPLY_MEAL_TEMPLATE_ITEMS_SQL, type ApplyMealTemplateResult } from "@/lib/repositories/meals";

const pg=new PGlite();
const userA="00000000-0000-4000-8000-000000000011",userB="00000000-0000-4000-8000-000000000012";
const templateId="10000000-0000-4000-8000-000000000011";
const foodId="20000000-0000-4000-8000-000000000011";
const date="2026-09-30",mealType="breakfast",today="2026-09-30";
const snapshot={schemaVersion:1,foodName:"同じ食品",sourceType:"USER",sourceCode:null,sourceVersion:null,basisQuantity:100,basisUnit:"g",defaultUnit:"g",gramsPerUnit:null,calories:100,proteinG:10,fatG:5,carbsG:20};

async function apply(userId:string,requestId:string):Promise<ApplyMealTemplateResult>{
  return pg.transaction(async tx=>{
    await tx.query(`select id from users where id=$1 for update`,[userId]);
    const prior=await tx.query(`select 1 from meal_template_applications where user_id=$1 and template_id=$2 and eaten_on=$3 and meal_type=$4 limit 1`,[userId,templateId,date,mealType]);
    const claimed=await tx.query<{id:string}>(`insert into meal_template_applications(user_id,request_id,template_id,eaten_on,meal_type)
      select $1,$2,t.id,$3,$4 from meal_templates t where t.id=$5 and t.user_id=$1 and $3::date<=$6::date
      and exists(select 1 from meal_template_items i where i.template_id=t.id)
      on conflict(user_id,request_id) do nothing returning id`,[userId,requestId,date,mealType,templateId,today]);
    if(!claimed.rows.length){
      const retry=await tx.query(`select 1 from meal_template_applications where user_id=$1 and request_id=$2`,[userId,requestId]);
      return {status:retry.rows.length?"duplicate_request":"unavailable",addedCount:0};
    }
    const inserted=await tx.query(APPLY_MEAL_TEMPLATE_ITEMS_SQL,[userId,templateId,date,mealType,today,claimed.rows[0].id]);
    if(!inserted.rows.length)return {status:"already_complete",addedCount:0};
    return {status:prior.rows.length?"restored_missing":"applied_all",addedCount:inserted.rows.length};
  });
}

describe("template item provenance reconciliation",()=>{
  beforeAll(async()=>pg.exec(`
    create table users(id uuid primary key);
    create table meal_templates(id uuid primary key,user_id uuid not null references users(id) on delete cascade,name text);
    create table meal_template_items(id uuid primary key default gen_random_uuid(),template_id uuid not null references meal_templates(id) on delete cascade,food_id uuid,food_name_snapshot text,food_snapshot jsonb,quantity numeric,unit text,sort_order integer);
    create table meal_template_applications(id uuid primary key default gen_random_uuid(),user_id uuid not null references users(id) on delete cascade,request_id uuid not null,template_id uuid references meal_templates(id) on delete set null,eaten_on date,meal_type text,unique(user_id,request_id));
    create table meal_items(id uuid primary key default gen_random_uuid(),user_id uuid not null references users(id) on delete cascade,eaten_on date,meal_type text,food_id uuid,food_name_snapshot text,food_snapshot jsonb,quantity numeric,unit text,weight_g numeric,calories numeric,protein_g numeric,fat_g numeric,carbs_g numeric,source_template_id uuid references meal_templates(id) on delete set null,source_template_item_id uuid references meal_template_items(id) on delete set null,template_application_id uuid references meal_template_applications(id) on delete set null);
    create unique index meal_items_template_source_unique on meal_items(user_id,eaten_on,meal_type,source_template_item_id) where source_template_item_id is not null;
    insert into users values('${userA}'),('${userB}');
    insert into meal_templates values('${templateId}','${userA}','A/B/C');
    insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order) values
      ('${templateId}','${foodId}','A','${JSON.stringify(snapshot)}',100,'g',0),
      ('${templateId}','${foodId}','B','${JSON.stringify(snapshot)}',200,'g',1),
      ('${templateId}','${foodId}','A duplicate','${JSON.stringify(snapshot)}',100,'g',2);
    insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,calories,protein_g,fat_g,carbs_g)
      values('${userA}','${date}','${mealType}','${foodId}','元からある同じ食品','${JSON.stringify(snapshot)}',100,'g',100,10,5,20);
  `));

  it("applies each template item identity once and makes exact retries idempotent",async()=>{
    const request="30000000-0000-4000-8000-000000000011";
    expect(await apply(userA,request)).toEqual({status:"applied_all",addedCount:3});
    expect(await apply(userA,request)).toEqual({status:"duplicate_request",addedCount:0});
    const rows=await pg.query(`select id from meal_items where user_id=$1 and source_template_id=$2`,[userA,templateId]);
    expect(rows.rows).toHaveLength(3);
    expect((await pg.query(`select id from meal_items where user_id=$1 and source_template_id is null`,[userA])).rows).toHaveLength(1);
  });

  it("restores only a missing identity without overwriting edited rows",async()=>{
    const items=await pg.query<{id:string;food_name_snapshot:string}>(`select id,food_name_snapshot from meal_template_items where template_id=$1 order by sort_order`,[templateId]);
    const [a,b]=items.rows;
    await pg.query(`update meal_items set quantity=150 where user_id=$1 and source_template_item_id=$2`,[userA,a.id]);
    await pg.query(`delete from meal_items where user_id=$1 and source_template_item_id=$2`,[userA,b.id]);
    expect(await apply(userA,"30000000-0000-4000-8000-000000000012")).toEqual({status:"restored_missing",addedCount:1});
    expect((await pg.query<{quantity:number}>(`select quantity::float8 quantity from meal_items where user_id=$1 and source_template_item_id=$2`,[userA,a.id])).rows[0].quantity).toBe(150);
    expect((await pg.query(`select id from meal_items where user_id=$1 and source_template_item_id=$2`,[userA,b.id])).rows).toHaveLength(1);
    expect(await apply(userA,"30000000-0000-4000-8000-000000000013")).toEqual({status:"already_complete",addedCount:0});
  });

  it("restores all deleted template rows and remains safe under concurrent reapply",async()=>{
    await pg.query(`delete from meal_items where user_id=$1 and source_template_id=$2`,[userA,templateId]);
    expect(await apply(userA,"30000000-0000-4000-8000-000000000014")).toEqual({status:"restored_missing",addedCount:3});
    const [missing]=await pg.query<{id:string}>(`select id from meal_template_items where template_id=$1 order by sort_order limit 1`,[templateId]).then(result=>result.rows);
    await pg.query(`delete from meal_items where user_id=$1 and source_template_item_id=$2`,[userA,missing.id]);
    const results=await Promise.all([
      apply(userA,"30000000-0000-4000-8000-000000000015"),
      apply(userA,"30000000-0000-4000-8000-000000000016"),
    ]);
    expect(results.map(result=>result.addedCount).sort()).toEqual([0,1]);
    expect((await pg.query(`select id from meal_items where user_id=$1 and source_template_item_id=$2`,[userA,missing.id])).rows).toHaveLength(1);
    const totals=await pg.query<{calories:number}>(`select sum(calories)::float8 calories from meal_items where user_id=$1 and source_template_id=$2`,[userA,templateId]);
    expect(totals.rows[0].calories).toBe(400);
  });

  it("adds newly defined items, blocks another user, and preserves meals when the template is deleted",async()=>{
    await pg.query(`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order) values($1,$2,'D',$3,50,'g',3)`,[templateId,foodId,JSON.stringify(snapshot)]);
    expect(await apply(userA,"30000000-0000-4000-8000-000000000017")).toEqual({status:"restored_missing",addedCount:1});
    expect(await apply(userB,"30000000-0000-4000-8000-000000000018")).toEqual({status:"unavailable",addedCount:0});
    const before=(await pg.query(`select id from meal_items where user_id=$1`,[userA])).rows.length;
    await pg.query(`delete from meal_templates where id=$1 and user_id=$2`,[templateId,userA]);
    expect((await pg.query(`select id from meal_items where user_id=$1`,[userA])).rows).toHaveLength(before);
    expect((await pg.query(`select id from meal_items where user_id=$1 and source_template_id is not null`,[userA])).rows).toHaveLength(0);
  });
});
