import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth/session";
import { isFutureDate, isIsoDate } from "@/lib/date";
import { deleteMealPhotoForWritableDate, getOwnedMealPhoto, replaceMealPhotoForWritableDate } from "@/lib/repositories/daily";
import { assertSameOrigin } from "@/lib/security";
import { downloadMealPhoto, removeMealPhoto, uploadMealPhoto } from "@/lib/storage";
import { MEAL_TYPES, type MealType } from "@/types/domain";
import { revalidatePath } from "next/cache";

export const runtime = "nodejs";
const MAX_BYTES = 1024 * 1024;

function isMealType(value: string): value is MealType {
  return MEAL_TYPES.includes(value as MealType);
}

function validParams(date: string, mealType: string): mealType is MealType {
  return isIsoDate(date) && isMealType(mealType);
}

function message(status: number, error: string) {
  return Response.json({ error }, { status });
}

export async function GET(_request: Request, { params }: { params: Promise<{ date: string; mealType: string }> }) {
  const user = await getCurrentUser();
  if (!user) return message(401, "ログインが必要です");
  const { date, mealType } = await params;
  if (!validParams(date, mealType)) return message(400, "日付または食事区分が正しくありません");
  const photo = await getOwnedMealPhoto(user.id, date, mealType);
  if (!photo) return message(404, "写真がありません");
  const blob = await downloadMealPhoto(photo.objectPath);
  if (!blob) return message(404, "写真がありません");
  return new Response(blob, { headers: { "Content-Type": photo.mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ date: string; mealType: string }> }) {
  try { await assertSameOrigin(); } catch { return message(403, "不正な送信元です"); }
  const user = await getCurrentUser();
  if (!user) return message(401, "ログインが必要です");
  const { date, mealType } = await params;
  if (!validParams(date, mealType)) return message(400, "日付または食事区分が正しくありません");
  if (isFutureDate(date)) return message(403, "未来日の写真は保存できません");
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BYTES + 64 * 1024) return message(413, "写真を自動処理できませんでした。別の写真をお試しください");

  const form = await request.formData();
  const file = form.get("photo");
  const width = Number(form.get("width"));
  const height = Number(form.get("height"));
  if (!(file instanceof File) || !["image/jpeg", "image/webp"].includes(file.type) || file.size < 1 || file.size > MAX_BYTES ||
    !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 2000 || height > 2000) {
    return message(400, "写真を自動処理できませんでした。別の写真をお試しください");
  }

  const extension = file.type === "image/webp" ? "webp" : "jpg";
  const objectPath = `users/${user.id}/${date}/${mealType}/${randomUUID()}.${extension}`;
  try {
    await uploadMealPhoto(objectPath, file);
    let previous: string | null | false;
    try {
      previous = await replaceMealPhotoForWritableDate({ userId: user.id, date, mealType, objectPath,
        mimeType: file.type, byteSize: file.size, width, height });
    } catch (error) {
      await removeMealPhoto(objectPath);
      throw error;
    }
    if (previous === false) {
      await removeMealPhoto(objectPath);
      return message(403, "未来日の写真は保存できません");
    }
    if (previous) {
      try { await removeMealPhoto(previous); }
      catch (error) { console.error("Replaced meal photo cleanup failed", error instanceof Error ? error.message : "unknown error"); }
    }
    revalidatePath(`/day/${date}`);
    revalidatePath(`/day/${date}/summary`);
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Meal photo upload failed", error instanceof Error ? error.message : "unknown error");
    return message(503, "写真を保存できませんでした");
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ date: string; mealType: string }> }) {
  try { await assertSameOrigin(); } catch { return message(403, "不正な送信元です"); }
  const user = await getCurrentUser();
  if (!user) return message(401, "ログインが必要です");
  const { date, mealType } = await params;
  if (!validParams(date, mealType)) return message(400, "日付または食事区分が正しくありません");
  if (isFutureDate(date)) return message(403, "未来日の写真は削除できません");
  try {
    const objectPath = await deleteMealPhotoForWritableDate(user.id, date, mealType);
    if (objectPath) {
      try { await removeMealPhoto(objectPath); }
      catch (error) { console.error("Deleted meal photo object cleanup failed", error instanceof Error ? error.message : "unknown error"); }
    }
    revalidatePath(`/day/${date}`);
    revalidatePath(`/day/${date}/summary`);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Meal photo delete failed", error instanceof Error ? error.message : "unknown error");
    return message(503, "写真を削除できませんでした");
  }
}
