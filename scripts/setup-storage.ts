import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "meal-photos";
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY (or legacy SUPABASE_SERVICE_ROLE_KEY) are required");

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: buckets, error: listError } = await supabase.storage.listBuckets();
if (listError) throw listError;
const current = buckets.find((entry) => entry.id === bucket);
if (!current) {
  const { error } = await supabase.storage.createBucket(bucket, { public: false, fileSizeLimit: 1024 * 1024, allowedMimeTypes: ["image/jpeg", "image/webp"] });
  if (error) throw error;
  console.log(`Created private Storage bucket: ${bucket}`);
} else {
  if (current.public) throw new Error(`Storage bucket ${bucket} is public; make it private before continuing`);
  const { error } = await supabase.storage.updateBucket(bucket, { public: false, fileSizeLimit: 1024 * 1024, allowedMimeTypes: ["image/jpeg", "image/webp"] });
  if (error) throw error;
  console.log(`Verified private Storage bucket: ${bucket}`);
}
