"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { foodSchema } from "@/lib/schemas";
import { withDb } from "@/lib/db";
import { assertSameOrigin } from "@/lib/security";
import { createUserFoodQuery, getFoodForUser, mutateFoodCatalog, requireFoodConfirmation } from "@/lib/repositories/foods";
import { inverseCatalogOperation, type CatalogOperation, type ConfirmedCatalogOperation } from "@/lib/food-organization";
import { normalizeFoodSearch } from "@/lib/search-normalization";
import { hasCompleteNutrition } from "@/types/domain";
import { actionErrorPath } from "@/lib/action-error-path";
import { normalizeFoodFormInput } from "@/lib/food-form-input";
import { z } from "zod";

export async function saveFood(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const parsed = foodSchema.safeParse(normalizeFoodFormInput(Object.fromEntries(formData)));
  if (!parsed.success) redirect(actionErrorPath("/foods/new", parsed.error.issues[0]?.message ?? "入力内容を確認してください"));
  const v = parsed.data;
  await withDb((sql) => createUserFoodQuery(sql,user.id,v));
  redirect("/foods");
}

export async function updateFood(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const parsed = foodSchema.safeParse(normalizeFoodFormInput(Object.fromEntries(formData)));
  if (!parsed.success) redirect(actionErrorPath(`/foods/${encodeURIComponent(id)}`, parsed.error.issues[0]?.message ?? "入力内容を確認してください"));
  const v = parsed.data;
  await withDb((sql) => sql`update foods set display_name=${v.displayName}, normalized_display_name=${normalizeFoodSearch(v.displayName)}, nutrition_basis_quantity=${v.basisQuantity},
    nutrition_basis_unit=${v.basisUnit}, default_unit=${v.defaultUnit}, grams_per_unit=${v.gramsPerUnit || null},
    calories=${v.calories}, protein_g=${v.proteinG}, fat_g=${v.fatG}, carbs_g=${v.carbsG}, updated_at=now()
    where id=${id} and owner_user_id=${user.id} and deleted_at is null`);
  revalidatePath("/foods");
  redirect("/foods");
}

export async function customizeFood(formData: FormData) {
  await assertSameOrigin();
  const user = await requireUser();
  const sourceId = String(formData.get("sourceFoodId") ?? "");
  const source = await getFoodForUser(sourceId, user.id);
  if (!source || source.ownerUserId !== null || !hasCompleteNutrition(source)) redirect(actionErrorPath("/foods", "カスタマイズできる食品が見つかりません"));
  const [copy] = await withDb((sql) => sql<Array<{ id: string }>>`insert into foods
    (owner_user_id, source_food_id, source_type, display_name, normalized_display_name, nutrition_basis_quantity, nutrition_basis_unit,
     default_unit, grams_per_unit, calories, protein_g, fat_g, carbs_g)
    values (${user.id}, ${source.id}, 'USER', ${`${source.displayName}（自分用）`}, ${normalizeFoodSearch(`${source.displayName}（自分用）`)}, ${source.basisQuantity},
      ${source.basisUnit}, ${source.defaultUnit}, ${source.gramsPerUnit}, ${source.calories}, ${source.proteinG},
      ${source.fatG}, ${source.carbsG}) returning id`);
  redirect(`/foods/${copy.id}`);
}

function revalidateFoodCatalog() {
  revalidatePath("/", "layout");
}

const catalogRequest = z.object({
  id: z.uuid(), operation: z.enum(["hide", "show", "trash", "restore"]),
});

export async function organizeFood(id: string, operation: CatalogOperation, skipConfirmation: boolean) {
  await assertSameOrigin();
  const user = await requireUser();
  const parsed = catalogRequest.safeParse({ id, operation });
  if (!parsed.success) return { status: "not_found" } as const;
  const result = await mutateFoodCatalog(user.id, parsed.data.id, parsed.data.operation, {
    skipConfirmation: skipConfirmation === true,
  });
  if (result.status === "changed") revalidateFoodCatalog();
  return result;
}

export async function undoFoodOrganization(id: string, operation: CatalogOperation, revision: string) {
  await assertSameOrigin();
  const user = await requireUser();
  const parsed = catalogRequest.safeParse({ id, operation });
  if (!parsed.success || !z.string().regex(/^\d{1,19}$/).safeParse(revision).success) {
    return { status: "not_found" } as const;
  }
  const result = await mutateFoodCatalog(user.id, parsed.data.id, inverseCatalogOperation[parsed.data.operation], {
    expectedRevision: revision,
  });
  if (result.status === "changed") revalidateFoodCatalog();
  return result;
}

export async function resetFoodConfirmation(operation: ConfirmedCatalogOperation) {
  await assertSameOrigin();
  const user = await requireUser();
  if (operation !== "hide" && operation !== "trash") return false;
  await requireFoodConfirmation(user.id, operation);
  revalidateFoodCatalog();
  return true;
}
