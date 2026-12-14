import "server-only";
import { createClient } from "@supabase/supabase-js";

export const MEAL_PHOTO_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "meal-photos";

function storageClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase Storage is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export async function uploadMealPhoto(path: string, body: Blob) {
  const { error } = await storageClient().storage.from(MEAL_PHOTO_BUCKET).upload(path, body, {
    contentType: body.type,
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw new Error(`Storage upload failed: ${error.message}`);
}

export async function downloadMealPhoto(path: string): Promise<Blob | null> {
  const { data, error } = await storageClient().storage.from(MEAL_PHOTO_BUCKET).download(path);
  if (error) return null;
  return data;
}

export async function removeMealPhoto(path: string): Promise<void> {
  const { error } = await storageClient().storage.from(MEAL_PHOTO_BUCKET).remove([path]);
  if (error) throw new Error(`Storage delete failed: ${error.message}`);
}
