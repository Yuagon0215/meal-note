"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { isFutureDate, isIsoDate } from "@/lib/date";
import { deleteDailyWeightForWritableDate, upsertDailyWeightForWritableDate } from "@/lib/repositories/daily";
import { assertSameOrigin } from "@/lib/security";

function dayError(date: string, message: string): never {
  redirect(`/day/${date}?error=${encodeURIComponent(message)}`);
}

export async function saveDailyWeight(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const date = String(formData.get("date") ?? "");
  const weightKg = Number(formData.get("weightKg"));
  if (!isIsoDate(date)) dayError("today", "日付を確認してください");
  if (!Number.isFinite(weightKg) || weightKg < 20 || weightKg > 500) dayError(date, "体重は20〜500kgで入力してください");
  if (isFutureDate(date)) dayError(date, "未来日の体重は記録できません");
  if (!await upsertDailyWeightForWritableDate(user.id, date, weightKg)) dayError(date, "体重を保存できませんでした");
  revalidatePath(`/day/${date}`);
}

export async function deleteDailyWeight(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const date = String(formData.get("date") ?? "");
  if (!isIsoDate(date)) dayError("today", "日付が正しくありません");
  if (isFutureDate(date)) dayError(date, "未来日の体重は削除できません");
  await deleteDailyWeightForWritableDate(user.id, date);
  revalidatePath(`/day/${date}`);
}
