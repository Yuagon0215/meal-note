import "server-only";
import type postgres from "postgres";
import { withDb } from "@/lib/db";
import { initialFoodSuggestionsQuery } from "@/lib/repositories/foods";
import { listMealTemplatesQuery, type MealItemView } from "@/lib/repositories/meals";
import type { DailyWeight, MealPhoto } from "@/lib/repositories/daily";
import type { FoodSuggestion } from "@/types/domain";
import type { MealTemplateView } from "@/lib/repositories/meals";

type DailyCore = {
  items: MealItemView[];
  previousItems: MealItemView[];
  photos: MealPhoto[];
  dailyWeight: DailyWeight | null;
};

export const DAILY_CORE_SQL = `select
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',mi.id,'mealType',mi.meal_type,'foodName',mi.food_name_snapshot,'quantity',mi.quantity::float8,'unit',mi.unit,
      'calories',mi.calories::float8,'proteinG',mi.protein_g::float8,'fatG',mi.fat_g::float8,'carbsG',mi.carbs_g::float8
    ) order by mi.created_at) from meal_items mi where mi.user_id=$1 and mi.eaten_on=$2),'[]'::jsonb) as items,
    coalesce((select jsonb_agg(jsonb_build_object(
      'id',mi.id,'mealType',mi.meal_type,'foodName',mi.food_name_snapshot,'quantity',mi.quantity::float8,'unit',mi.unit,
      'calories',mi.calories::float8,'proteinG',mi.protein_g::float8,'fatG',mi.fat_g::float8,'carbsG',mi.carbs_g::float8
    ) order by mi.created_at) from meal_items mi where $3 and mi.user_id=$1 and mi.eaten_on=$4),'[]'::jsonb) as "previousItems",
    coalesce((select jsonb_agg(jsonb_build_object(
      'mealType',p.meal_type,'objectPath',p.object_path,'mimeType',p.mime_type,'byteSize',p.byte_size,'width',p.width,'height',p.height
    ) order by p.meal_type) from meal_photos p where p.user_id=$1 and p.eaten_on=$2),'[]'::jsonb) as photos,
    (select jsonb_build_object('weightKg',w.weight_kg::float8) from daily_weights w where w.user_id=$1 and w.recorded_on=$2 limit 1) as "dailyWeight"`;

export function dailyCoreQuery(sql:postgres.TransactionSql,userId:string,date:string,previousDate:string|null):Promise<DailyCore> {
  return sql.unsafe<DailyCore[]>(DAILY_CORE_SQL,[userId,date,previousDate !== null,previousDate ?? date])
    .then((rows) => rows[0]);
}

export type DailyPageBundle = DailyCore & { foods:FoodSuggestion[]; templates:MealTemplateView[] };

export function getDailyPageBundle(userId:string,date:string,previousDate:string):Promise<DailyPageBundle> {
  return withDb(async (sql) => {
    const [core, foods, templates] = await Promise.all([
      dailyCoreQuery(sql,userId,date,previousDate),
      initialFoodSuggestionsQuery(sql,userId),
      listMealTemplatesQuery(sql,userId),
    ]);
    return { ...core, foods, templates };
  });
}

export function getDailySummaryBundle(userId:string,date:string):Promise<DailyCore> {
  return withDb((sql) => dailyCoreQuery(sql,userId,date,null));
}
