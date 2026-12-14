import type postgres from "postgres";
import { withDb } from "@/lib/db";
import { todayInAppTimeZone } from "@/lib/date";
import type { MealType } from "@/types/domain";

export type MealPhoto = { mealType: MealType; objectPath: string; mimeType: "image/jpeg" | "image/webp"; byteSize: number; width: number; height: number };
export type DailyWeight = { weightKg: number };

export function dayPhotosQuery(sql: postgres.TransactionSql, userId: string, date: string) {
  return sql<MealPhoto[]>`select meal_type as "mealType", object_path as "objectPath", mime_type as "mimeType",
    byte_size as "byteSize", width, height from meal_photos where user_id=${userId} and eaten_on=${date}`;
}

export function getDayPhotos(userId: string, date: string) {
  return withDb((sql) => dayPhotosQuery(sql, userId, date));
}

export async function getOwnedMealPhoto(userId: string, date: string, mealType: MealType): Promise<MealPhoto | null> {
  const rows = await withDb((sql) => sql<MealPhoto[]>`select meal_type as "mealType", object_path as "objectPath", mime_type as "mimeType",
    byte_size as "byteSize", width, height from meal_photos where user_id=${userId} and eaten_on=${date} and meal_type=${mealType} limit 1`);
  return rows[0] ?? null;
}

export async function replaceMealPhotoForWritableDate(input: { userId: string; date: string; mealType: MealType; objectPath: string; mimeType: string; byteSize: number; width: number; height: number }): Promise<string | null | false> {
  const today = todayInAppTimeZone();
  return withDb(async (sql) => {
    const previous = await sql<Array<{ objectPath: string }>>`select object_path as "objectPath" from meal_photos
      where user_id=${input.userId} and eaten_on=${input.date} and meal_type=${input.mealType} for update`;
    const rows = await sql`insert into meal_photos(user_id,eaten_on,meal_type,object_path,mime_type,byte_size,width,height)
      select ${input.userId},${input.date},${input.mealType},${input.objectPath},${input.mimeType},${input.byteSize},${input.width},${input.height}
      where ${input.date}::date <= ${today}::date
      on conflict(user_id,eaten_on,meal_type) do update set object_path=excluded.object_path,mime_type=excluded.mime_type,
      byte_size=excluded.byte_size,width=excluded.width,height=excluded.height,updated_at=now() returning object_path`;
    if (!rows.length) return false;
    return previous[0]?.objectPath ?? null;
  });
}

export async function deleteMealPhotoForWritableDate(userId: string, date: string, mealType: MealType): Promise<string | null> {
  const today = todayInAppTimeZone();
  const rows = await withDb((sql) => sql<Array<{ objectPath: string }>>`delete from meal_photos
    where user_id=${userId} and eaten_on=${date} and meal_type=${mealType} and eaten_on <= ${today}::date returning object_path as "objectPath"`);
  return rows[0]?.objectPath ?? null;
}

export async function getDailyWeight(userId: string, date: string): Promise<DailyWeight | null> {
  const rows = await withDb((sql) => sql<DailyWeight[]>`select weight_kg::float8 as "weightKg" from daily_weights where user_id=${userId} and recorded_on=${date} limit 1`);
  return rows[0] ?? null;
}

export async function upsertDailyWeightForWritableDate(userId: string, date: string, weightKg: number): Promise<boolean> {
  const today = todayInAppTimeZone();
  const rows = await withDb((sql) => sql`insert into daily_weights(user_id,recorded_on,weight_kg)
    select ${userId},${date},${weightKg} where ${date}::date <= ${today}::date
    on conflict(user_id,recorded_on) do update set weight_kg=excluded.weight_kg,updated_at=now() returning user_id`);
  return rows.length === 1;
}

export async function deleteDailyWeightForWritableDate(userId: string, date: string): Promise<boolean> {
  const today = todayInAppTimeZone();
  const rows = await withDb((sql) => sql`delete from daily_weights where user_id=${userId} and recorded_on=${date} and recorded_on <= ${today}::date returning user_id`);
  return rows.length === 1;
}
