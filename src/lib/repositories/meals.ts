import type postgres from "postgres";
import { withDb } from "@/lib/db";
import { monthBounds } from "@/lib/date";
import type { MealType } from "@/types/domain";
import type { FoodSnapshotV1 } from "@/types/food-snapshot";
import { todayInAppTimeZone } from "@/lib/date";

export type MealItemView = { id: string; mealType: MealType; foodName: string; quantity: number; unit: string; calories: number; proteinG: number; fatG: number; carbsG: number };
export type MealTemplateItemView = { id:string; foodId:string|null; foodName:string; foodSnapshot:FoodSnapshotV1; quantity:number; unit:string };
export type MealTemplateView = { id:string; name:string; items:MealTemplateItemView[] };

export function dayMealItemsQuery(sql: postgres.TransactionSql, userId: string, date: string) {
  return sql<MealItemView[]>`select id, meal_type as "mealType", food_name_snapshot as "foodName",
    quantity::float8, unit, calories::float8, protein_g::float8 as "proteinG", fat_g::float8 as "fatG", carbs_g::float8 as "carbsG"
    from meal_items where user_id=${userId} and eaten_on=${date} order by created_at`;
}

export function mealDatesForMonthQuery(sql: postgres.TransactionSql, userId: string, month: string) {
  const { start, endExclusive } = monthBounds(month);
  return sql<Array<{ date: string }>>`select distinct eaten_on::text as date from meal_items
    where user_id=${userId} and eaten_on >= ${start} and eaten_on < ${endExclusive} order by date`;
}

export function getDayMealItems(userId: string, date: string) {
  return withDb((sql) => dayMealItemsQuery(sql, userId, date));
}

export async function getMealDatesForMonth(userId: string, month: string): Promise<Set<string>> {
  const rows = await withDb((sql) => mealDatesForMonthQuery(sql, userId, month));
  return new Set(rows.map((row) => row.date));
}

export type CreateMealItemInput = {
  userId: string; eatenOn: string; mealType: MealType; creationRequestId: string; foodId: string; foodName: string;
  snapshot: FoodSnapshotV1; quantity: number; unit: string; weightG: number | null;
  calories: number; proteinG: number; fatG: number; carbsG: number;
};

export async function createMealItemForWritableDateQuery(sql:postgres.TransactionSql,input:CreateMealItemInput):Promise<boolean> {
  const today = todayInAppTimeZone();
  const rows = await sql<Array<{ id: string }>>`insert into meal_items
    (user_id, eaten_on, meal_type, creation_request_id, food_id, food_name_snapshot, food_snapshot, quantity, unit, weight_g, calories, protein_g, fat_g, carbs_g)
    select ${input.userId}, ${input.eatenOn}, ${input.mealType}, ${input.creationRequestId}, ${input.foodId}, ${input.foodName}, ${sql.json(input.snapshot)},
      ${input.quantity}, ${input.unit}, ${input.weightG}, ${input.calories}, ${input.proteinG}, ${input.fatG}, ${input.carbsG}
    where ${input.eatenOn}::date <= ${today}::date
    on conflict (user_id, creation_request_id) where creation_request_id is not null do nothing returning id`;
  return rows.length === 1;
}

export function createMealItemForWritableDate(input:CreateMealItemInput):Promise<boolean> {
  return withDb((sql) => createMealItemForWritableDateQuery(sql,input));
}

export function getOwnedMealItemForUpdate(userId: string, id: string) {
  return withDb((sql) => sql<Array<{ eatenOn: string; unit: string; foodSnapshot: FoodSnapshotV1 }>>`
    select eaten_on::text as "eatenOn", unit, food_snapshot as "foodSnapshot" from meal_items
    where id=${id} and user_id=${userId} limit 1`);
}

export async function updateMealItemForWritableDate(input: { userId: string; id: string; quantity: number; weightG: number | null; calories: number; proteinG: number; fatG: number; carbsG: number }): Promise<boolean> {
  const today = todayInAppTimeZone();
  const rows = await withDb((sql) => sql<Array<{ id: string }>>`update meal_items set quantity=${input.quantity}, weight_g=${input.weightG},
    calories=${input.calories}, protein_g=${input.proteinG}, fat_g=${input.fatG}, carbs_g=${input.carbsG}, updated_at=now()
    where id=${input.id} and user_id=${input.userId} and eaten_on <= ${today}::date returning id`);
  return rows.length === 1;
}

export async function deleteMealItemForWritableDate(userId: string, id: string): Promise<boolean> {
  const today = todayInAppTimeZone();
  const rows = await withDb((sql) => sql<Array<{ id: string }>>`delete from meal_items
    where id=${id} and user_id=${userId} and eaten_on <= ${today}::date returning id`);
  return rows.length === 1;
}

export const COPY_PREVIOUS_MEAL_SQL = `with source_items as materialized (
    select meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g
    from meal_items where user_id=$1 and eaten_on=$2::date and meal_type=$4
  ), active_copy as materialized (
    select 1 from meal_copy_operations o
    where o.user_id=$1 and o.source_date=$2::date and o.target_date=$3::date and o.meal_type=$4 and (
      exists(select 1 from meal_items i where i.copy_operation_id=o.id)
      or (o.legacy_blocked and exists(select 1 from meal_items i where i.user_id=$1 and i.eaten_on=$3::date and i.meal_type=$4))
    ) limit 1
  ), claimed_request as (
    insert into meal_copy_requests(user_id,request_id,source_date,target_date,meal_type)
    select $1,$6::uuid,$2::date,$3::date,$4
    where $3::date <= $5::date and exists(select 1 from source_items) and not exists(select 1 from active_copy)
    on conflict(user_id,request_id) do nothing returning 1
  ), claimed_operation as (
    insert into meal_copy_operations(user_id,source_date,target_date,meal_type,legacy_blocked)
    select $1,$2::date,$3::date,$4,false from claimed_request
    on conflict(user_id,source_date,target_date,meal_type)
    do update set created_at=now(),legacy_blocked=false returning id
  )
  insert into meal_items(user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g,copy_operation_id)
  select $1,$3::date,s.meal_type,s.food_id,s.food_name_snapshot,s.food_snapshot,s.quantity,s.unit,s.weight_g,s.calories,s.protein_g,s.fat_g,s.carbs_g,c.id
  from source_items s cross join claimed_operation c returning meal_items.id`;

export type CopyPreviousMealResult = "copied" | "duplicate" | "unavailable";

export async function copyPreviousMeal(userId:string, sourceDate:string, targetDate:string, mealType:MealType, requestId:string): Promise<CopyPreviousMealResult> {
  return withDb(async (sql) => {
    // A separate statement gives a waiter a fresh READ COMMITTED snapshot after
    // the prior copy commits. This protects distinct concurrent request IDs too.
    await sql`select id from users where id=${userId} for update`;
    const rows=await sql.unsafe<Array<{id:string}>>(COPY_PREVIOUS_MEAL_SQL,[userId,sourceDate,targetDate,mealType,todayInAppTimeZone(),requestId]);
    if (rows.length > 0) return "copied";
    const source=await sql`select 1 from meal_items where user_id=${userId} and eaten_on=${sourceDate} and meal_type=${mealType} limit 1`;
    return source.length > 0 ? "duplicate" : "unavailable";
  });
}

export async function listMealTemplatesQuery(sql:postgres.TransactionSql,userId:string):Promise<MealTemplateView[]> {
  const rows=await sql<Array<{id:string;name:string;itemId:string|null;foodId:string|null;foodName:string|null;foodSnapshot:FoodSnapshotV1|null;quantity:number|null;unit:string|null}>>`
    select t.id,t.name,i.id as "itemId",i.food_id as "foodId",i.food_name_snapshot as "foodName",i.food_snapshot as "foodSnapshot",i.quantity::float8,i.unit from meal_templates t
    left join meal_template_items i on i.template_id=t.id where t.user_id=${userId} order by t.updated_at desc,i.sort_order`;
  const map=new Map<string,MealTemplateView>(); for(const row of rows){const t=map.get(row.id)??{id:row.id,name:row.name,items:[]}; if(row.itemId&&row.foodName&&row.foodSnapshot&&row.quantity&&row.unit)t.items.push({id:row.itemId,foodId:row.foodId,foodName:row.foodName,foodSnapshot:row.foodSnapshot,quantity:row.quantity,unit:row.unit}); map.set(row.id,t);} return [...map.values()];
}

export function listMealTemplates(userId:string):Promise<MealTemplateView[]> {return withDb(sql=>listMealTemplatesQuery(sql,userId));}

export async function getMealTemplate(userId:string,id:string):Promise<MealTemplateView|null>{return (await listMealTemplates(userId)).find(template=>template.id===id)??null;}

export async function addMealTemplateItem(input:{userId:string;templateId:string;foodId:string;foodName:string;foodSnapshot:FoodSnapshotV1;quantity:number;unit:string}):Promise<boolean>{
  const rows=await withDb(sql=>sql<Array<{id:string}>>`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order)
    select t.id,${input.foodId},${input.foodName},${sql.json(input.foodSnapshot)},${input.quantity},${input.unit},coalesce((select max(sort_order)+1 from meal_template_items where template_id=t.id),0)
    from meal_templates t where t.id=${input.templateId} and t.user_id=${input.userId} returning id`); return rows.length===1;
}

export function getOwnedTemplateItem(userId:string,itemId:string){return withDb(sql=>sql<Array<{templateId:string;foodSnapshot:FoodSnapshotV1}>>`select i.template_id as "templateId",i.food_snapshot as "foodSnapshot" from meal_template_items i join meal_templates t on t.id=i.template_id where i.id=${itemId} and t.user_id=${userId} limit 1`)}
export async function updateMealTemplateItem(userId:string,itemId:string,quantity:number,unit:string):Promise<boolean>{const rows=await withDb(sql=>sql`update meal_template_items i set quantity=${quantity},unit=${unit} from meal_templates t where i.id=${itemId} and t.id=i.template_id and t.user_id=${userId} returning i.id`);return rows.length===1;}
export async function deleteMealTemplateItem(userId:string,itemId:string):Promise<boolean>{const rows=await withDb(sql=>sql`delete from meal_template_items i using meal_templates t where i.id=${itemId} and t.id=i.template_id and t.user_id=${userId} returning i.id`);return rows.length===1;}

export async function createTemplateFromMeal(userId:string,date:string,mealType:MealType,name:string):Promise<boolean>{
  return withDb(async sql=>{const items=await sql`select * from meal_items where user_id=${userId} and eaten_on=${date} and meal_type=${mealType} order by created_at`; if(!items.length)return false;
    const [template]=await sql<Array<{id:string}>>`insert into meal_templates(user_id,name) values(${userId},${name}) returning id`;
    for(const [index,item] of items.entries()) await sql`insert into meal_template_items(template_id,food_id,food_name_snapshot,food_snapshot,quantity,unit,sort_order) values(${template.id},${item.food_id},${item.food_name_snapshot},${sql.json(item.food_snapshot)},${item.quantity},${item.unit},${index})`; return true;});
}

export const APPLY_MEAL_TEMPLATE_ITEMS_SQL = `insert into meal_items
  (user_id,eaten_on,meal_type,food_id,food_name_snapshot,food_snapshot,quantity,unit,weight_g,calories,protein_g,fat_g,carbs_g,
   source_template_id,source_template_item_id,template_application_id)
  select $1,$3::date,$4,i.food_id,i.food_name_snapshot,i.food_snapshot,i.quantity,i.unit,
  case when i.unit='g' then i.quantity when i.unit=i.food_snapshot->>'defaultUnit' then i.quantity*(i.food_snapshot->>'gramsPerUnit')::numeric else null end,
  (i.food_snapshot->>'calories')::numeric*(case when (i.food_snapshot->>'basisUnit')='g' and i.unit<>'g' then i.quantity*(i.food_snapshot->>'gramsPerUnit')::numeric else i.quantity end)/(i.food_snapshot->>'basisQuantity')::numeric,
  (i.food_snapshot->>'proteinG')::numeric*(case when (i.food_snapshot->>'basisUnit')='g' and i.unit<>'g' then i.quantity*(i.food_snapshot->>'gramsPerUnit')::numeric else i.quantity end)/(i.food_snapshot->>'basisQuantity')::numeric,
  (i.food_snapshot->>'fatG')::numeric*(case when (i.food_snapshot->>'basisUnit')='g' and i.unit<>'g' then i.quantity*(i.food_snapshot->>'gramsPerUnit')::numeric else i.quantity end)/(i.food_snapshot->>'basisQuantity')::numeric,
  (i.food_snapshot->>'carbsG')::numeric*(case when (i.food_snapshot->>'basisUnit')='g' and i.unit<>'g' then i.quantity*(i.food_snapshot->>'gramsPerUnit')::numeric else i.quantity end)/(i.food_snapshot->>'basisQuantity')::numeric,
  t.id,i.id,$6::uuid
  from meal_templates t join meal_template_items i on i.template_id=t.id
  where t.id=$2::uuid and t.user_id=$1::uuid and $3::date<=$5::date
    and not exists (
      select 1 from meal_items existing
      where existing.user_id=$1::uuid and existing.eaten_on=$3::date and existing.meal_type=$4
        and existing.source_template_item_id=i.id
    )
  order by i.sort_order
  on conflict (user_id,eaten_on,meal_type,source_template_item_id)
    where source_template_item_id is not null do nothing
  returning id`;

export type ApplyMealTemplateResult = {
  status:"applied_all"|"restored_missing"|"already_complete"|"duplicate_request"|"unavailable";
  addedCount:number;
};

export async function applyMealTemplate(userId:string,templateId:string,date:string,mealType:MealType,requestId:string):Promise<ApplyMealTemplateResult>{
  const today=todayInAppTimeZone();
  return withDb(async sql=>{
    // Distinct request IDs can arrive concurrently. Serializing per user keeps
    // missing-item detection and insertion in one fresh READ COMMITTED view;
    // the partial unique index is the final duplicate guard.
    await sql`select id from users where id=${userId} for update`;
    const priorApplications=await sql`select 1 from meal_template_applications
      where user_id=${userId} and template_id=${templateId} and eaten_on=${date} and meal_type=${mealType} limit 1`;
    const claimed=await sql<Array<{id:string}>>`insert into meal_template_applications(user_id,request_id,template_id,eaten_on,meal_type)
      select ${userId},${requestId},t.id,${date},${mealType} from meal_templates t
      where t.id=${templateId} and t.user_id=${userId} and ${date}::date<=${today}::date
        and exists(select 1 from meal_template_items i where i.template_id=t.id)
      on conflict(user_id,request_id) do nothing returning id`;
    if(!claimed.length){
      const retried=await sql`select 1 from meal_template_applications where user_id=${userId} and request_id=${requestId} limit 1`;
      return {status:retried.length?"duplicate_request":"unavailable",addedCount:0};
    }
    const rows=await sql.unsafe<Array<{id:string}>>(APPLY_MEAL_TEMPLATE_ITEMS_SQL,[userId,templateId,date,mealType,today,claimed[0].id]);
    if(!rows.length)return {status:"already_complete",addedCount:0};
    return {status:priorApplications.length?"restored_missing":"applied_all",addedCount:rows.length};
  });
}

export function renameMealTemplate(userId:string,id:string,name:string){return withDb(sql=>sql`update meal_templates set name=${name},updated_at=now() where id=${id} and user_id=${userId}`)}
export function deleteMealTemplate(userId:string,id:string){return withDb(sql=>sql`delete from meal_templates where id=${id} and user_id=${userId}`)}
