"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { inlineFoodMealSchema, mealItemSchema } from "@/lib/schemas";
import { createUserFoodQuery, getFoodForUser } from "@/lib/repositories/foods";
import { snapshotFood, nutritionFromSnapshot } from "@/lib/meal-snapshot";
import type { FoodSnapshotV1 } from "@/types/food-snapshot";
import { assertSameOrigin } from "@/lib/security";
import { isFutureDate, isIsoDate } from "@/lib/date";
import { hasCompleteNutrition } from "@/types/domain";
import { availableUnits } from "@/lib/food-units";
import { createMealItemForWritableDate, createMealItemForWritableDateQuery, deleteMealItemForWritableDate, getOwnedMealItemForUpdate, updateMealItemForWritableDate } from "@/lib/repositories/meals";
import { actionErrorPath } from "@/lib/action-error-path";
import { normalizeFoodFormInput } from "@/lib/food-form-input";
import { withDb } from "@/lib/db";

export type InlineFoodMealState = { status:"idle" | "error" | "success"; error?:string };

export async function createInlineFoodAndMeal(_state:InlineFoodMealState,formData:FormData):Promise<InlineFoodMealState> {
  await assertSameOrigin();
  const user=await requireUser();
  const parsed=inlineFoodMealSchema.safeParse(normalizeFoodFormInput(Object.fromEntries(formData)));
  if(!parsed.success) return { status:"error",error:parsed.error.issues[0]?.message ?? "入力内容を確認してください" };
  const v=parsed.data;
  if(!isIsoDate(v.eatenOn)) return { status:"error",error:"日付を確認してください" };
  if(isFutureDate(v.eatenOn)) return { status:"error",error:"未来日の記録は追加できません" };
  try {
    await withDb(async(sql)=>{
      const [food]=await createUserFoodQuery(sql,user.id,v);
      if(!food||!hasCompleteNutrition(food)) throw new Error("food creation failed");
      if(!availableUnits(food).includes(v.mealUnit)) throw new Error("invalid meal unit");
      const snapshot=snapshotFood(food);
      const { nutrition,weightG }=nutritionFromSnapshot(snapshot,v.mealQuantity,v.mealUnit);
      const created=await createMealItemForWritableDateQuery(sql,{userId:user.id,eatenOn:v.eatenOn,mealType:v.mealType,
        creationRequestId:v.creationRequestId,foodId:food.id,foodName:food.displayName,snapshot,quantity:v.mealQuantity,unit:v.mealUnit,weightG,
        calories:nutrition.calories,proteinG:nutrition.proteinG,fatG:nutrition.fatG,carbsG:nutrition.carbsG});
      if(!created){
        const existing=await sql`select 1 from meal_items where user_id=${user.id} and creation_request_id=${v.creationRequestId}
          and food_id=${food.id} and eaten_on=${v.eatenOn}::date and meal_type=${v.mealType} limit 1`;
        if(!existing.length) throw new Error("meal creation failed");
      }
    });
  } catch {
    return { status:"error",error:"保存できませんでした。入力内容を確認して、もう一度お試しください" };
  }
  revalidatePath(`/day/${v.eatenOn}`);
  revalidatePath("/beast/[date]", "page");
  revalidatePath(`/day/${v.eatenOn}/summary`);
  revalidatePath("/foods");
  return { status:"success" };
}

export async function addMealItem(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const parsed = mealItemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success || !isIsoDate(parsed.data.eatenOn)) redirect(actionErrorPath("/day/today", "入力内容を確認してください"));
  const v = parsed.data;
  if (isFutureDate(v.eatenOn)) redirect(actionErrorPath(`/day/${v.eatenOn}`, "未来日の記録は追加できません"));
  const food = await getFoodForUser(v.foodId, user.id);
  if (!food || !hasCompleteNutrition(food)) redirect(actionErrorPath(`/day/${v.eatenOn}`, "栄養値が揃った食品を選択してください"));
  if (!availableUnits(food).includes(v.unit)) redirect(actionErrorPath(`/day/${v.eatenOn}`, "この食品では選択した単位を使用できません"));
  const snapshot = snapshotFood(food);
  const { nutrition, weightG } = nutritionFromSnapshot(snapshot, v.quantity, v.unit);
  await createMealItemForWritableDate({ userId: user.id, eatenOn: v.eatenOn, mealType: v.mealType,
    creationRequestId: v.creationRequestId, foodId: food.id, foodName: food.displayName, snapshot, quantity: v.quantity, unit: v.unit, weightG,
    calories: nutrition.calories, proteinG: nutrition.proteinG, fatG: nutrition.fatG, carbsG: nutrition.carbsG });
  revalidatePath(`/day/${v.eatenOn}`);
  revalidatePath("/beast/[date]", "page");
}

export async function updateMealItem(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const quantity = Number(formData.get("quantity"));
  const rows: Array<{ eatenOn: string; unit: string; foodSnapshot: FoodSnapshotV1 }> = await getOwnedMealItemForUpdate(user.id, id);
  const item = rows[0];
  if (!item || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100_000) redirect(actionErrorPath("/day/today", "入力内容を確認してください"));
  if (isFutureDate(item.eatenOn)) redirect(actionErrorPath(`/day/${item.eatenOn}`, "未来日の記録は変更できません"));
  const { nutrition, weightG } = nutritionFromSnapshot(item.foodSnapshot, quantity, item.unit);
  const updated = await updateMealItemForWritableDate({ userId: user.id, id, quantity, weightG, calories: nutrition.calories,
    proteinG: nutrition.proteinG, fatG: nutrition.fatG, carbsG: nutrition.carbsG });
  if (!updated) redirect(actionErrorPath(`/day/${item.eatenOn}`, "記録を変更できませんでした"));
  revalidatePath(`/day/${item.eatenOn}`);
  revalidatePath("/beast/[date]", "page");
}

export async function deleteMealItem(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const rows = await getOwnedMealItemForUpdate(user.id, id);
  const item = rows[0];
  if (!item) return;
  if (isFutureDate(item.eatenOn)) redirect(actionErrorPath(`/day/${item.eatenOn}`, "未来日の記録は削除できません"));
  const deleted = await deleteMealItemForWritableDate(user.id, id);
  if (!deleted) redirect(actionErrorPath(`/day/${item.eatenOn}`, "記録を削除できませんでした"));
  revalidatePath(`/day/${item.eatenOn}`);
  revalidatePath("/beast/[date]", "page");
}
