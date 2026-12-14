import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { withDb } from "@/lib/db";
import { organizeFood, resetFoodConfirmation, undoFoodOrganization } from "@/app/actions/foods";
import { searchFoodIndex } from "@/lib/client-food-search";
import { nutritionFromSnapshot, snapshotFood } from "@/lib/meal-snapshot";
import { getBeastHistory } from "@/lib/repositories/beast-history";
import { getOwnedMealPhoto, getDailyWeight, upsertDailyWeightForWritableDate, replaceMealPhotoForWritableDate, deleteMealPhotoForWritableDate, deleteDailyWeightForWritableDate } from "@/lib/repositories/daily";
import {
  archiveUserFood, createUserFoodQuery, getFoodForUser, getFoodSearchIndex,
  initialFoodSuggestions, searchFoods, setFoodFavorite,
  listOrganizedFoods, restoreUserFood, setFoodHidden,
} from "@/lib/repositories/foods";
import {
  applyMealTemplate, createMealItemForWritableDate, createTemplateFromMeal,
  deleteMealItemForWritableDate, getDayMealItems, getMealTemplate, listMealTemplates,
} from "@/lib/repositories/meals";
import { changedGroups, digestRows, type Groups } from "../../scripts/data-preservation";
import { baselineQueries, storageQueries, streakQuery } from "../../scripts/data-preservation-queries";

let pg: PGlite;
let fixtureBackup: Blob;
let signedInUser: string;
const checkOrigin = vi.fn();
const invalidate = vi.fn();

function parameters(parts: TemplateStringsArray) {
  return parts.reduce((sql, part, index) => sql + (index ? `$${index}` : "") + part, "");
}

function runtimeTransaction<T>(operation: (sql: unknown) => Promise<T>, readOnly: boolean) {
  return pg.transaction(async tx => {
    if (readOnly) await tx.exec("set transaction isolation level repeatable read read only");
    await tx.exec("set local role meal_app");
    const query = (text: string, values: unknown[]) => tx.query(text, values).then(result => result.rows);
    const sql = (parts: TemplateStringsArray, ...values: unknown[]) => query(parameters(parts), values);
    return operation(Object.assign(sql, { unsafe: query, json: (value: unknown) => JSON.stringify(value) }));
  });
}

vi.mock("@/lib/db", () => ({
  withDb: <T>(operation: (sql: unknown) => Promise<T>) => runtimeTransaction(operation, false),
  withReadOnlyDb: <T>(operation: (sql: unknown) => Promise<T>) => runtimeTransaction(operation, true),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: signedInUser }) }));
vi.mock("@/lib/security", () => ({ assertSameOrigin: () => checkOrigin() }));
vi.mock("next/cache", () => ({ revalidatePath: (...args: unknown[]) => invalidate(...args) }));

const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const customA = "10000000-0000-4000-8000-000000000001";
const customB = "10000000-0000-4000-8000-000000000002";
const official = "10000000-0000-4000-8000-000000000003";
const templateA = "20000000-0000-4000-8000-000000000001";
const templateB = "20000000-0000-4000-8000-000000000002";
const templateItem = "30000000-0000-4000-8000-000000000001";
const date = "2026-11-20";
const key = Buffer.alloc(32, 19);
const extensions = { pgcrypto, pg_trgm };

beforeAll(async () => {
  const database = await PGlite.create({ extensions });
  try {
    await database.exec(`
      create role anon;
      create role authenticated;
      alter default privileges in schema public grant all on tables to anon, authenticated;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit integer, allowed_mime_types text[]);
      create table storage.objects(bucket_id text references storage.buckets(id), name text, metadata jsonb, primary key(bucket_id, name));
    `);
    const migrations = new URL("../../supabase/migrations/", import.meta.url);
    for (const filename of (await readdir(migrations)).filter(name => name.endsWith(".sql")).sort()) {
      await database.exec(await readFile(new URL(filename, migrations), "utf8"));
    }
    await database.exec(`
      insert into users (id, username, normalized_username, password_hash, beast_mode_enabled)
      values ('${a}', 'fixture-a', 'fixture-a', 'synthetic-hash', true),
             ('${b}', 'fixture-b', 'fixture-b', 'synthetic-hash', false);
      insert into foods(id, owner_user_id, source_type, source_code, source_version, display_name,
        normalized_display_name, nutrition_basis_quantity, nutrition_basis_unit, default_unit,
        calories, protein_g, fat_g, carbs_g, is_featured)
      values ('${customA}', '${a}', 'USER', null, null, 'Alpha food', 'alpha food', 100, 'g','g', 200,20,10,30,false),
             ('${customB}', '${b}', 'USER', null, null, 'Beta food', 'beta food', 100, 'g','g', 500,50,40,60,false),
             ('${official}', null, 'MEXT', 'fixture', '1', 'Official food', 'official food', 100, 'g','g', 90,2,1,19,true);
      insert into food_aliases(food_id, alias, normalized_alias) values ('${official}', 'Official alias', 'official alias');
      insert into food_favorites(user_id, food_id) values ('${a}', '${customA}'), ('${b}', '${customB}'), ('${b}', '${official}');
      insert into meal_templates(id, user_id, name) values ('${templateA}', '${a}', 'Alpha template'), ('${templateB}', '${b}', 'Beta template');
      insert into meal_template_items(id, template_id, food_id, food_name_snapshot, food_snapshot, quantity, unit, sort_order)
      values ('${templateItem}', '${templateA}', '${customA}', 'Alpha food', '{"schemaVersion":1,"calories":200}', 100, 'g', 0);
      insert into meal_template_items(template_id, food_id, food_name_snapshot, food_snapshot, quantity, unit, sort_order)
      values ('${templateA}', '${official}', 'Official food', '{"schemaVersion":1,"calories":90}', 100, 'g', 1),
             ('${templateB}', '${customB}', 'Beta food', '{"schemaVersion":1,"calories":500}', 100, 'g', 0);
      insert into meal_items(user_id, eaten_on, meal_type, food_id, food_name_snapshot, food_snapshot,
        quantity, unit, calories, protein_g, fat_g, carbs_g, source_template_id, source_template_item_id)
      values ('${a}', '${date}', 'breakfast', '${customA}', 'Alpha food', '{"schemaVersion":1,"calories":200}',
                100, 'g', 200, 20, 10, 30, '${templateA}', '${templateItem}'),
             ('${a}', '${date}', 'dinner', '${official}', 'Official food', '{"schemaVersion":1,"calories":90}',
                100, 'g', 90, 2, 1, 19, null, null),
             ('${a}', '2026-11-19', 'other', '${customA}', 'Alpha food', '{"schemaVersion":1,"calories":200}',
                50, 'g', 100, 10, 5, 15, null, null),
             ('${b}', '${date}', 'breakfast', '${customB}', 'Beta food', '{"schemaVersion":1,"calories":500}',
                100, 'g', 500, 50, 40, 60, null, null);
      insert into meal_photos(user_id, eaten_on, meal_type, object_path, mime_type, byte_size, width, height)
      values ('${a}', '${date}', 'breakfast', 'synthetic/a.jpg', 'image/jpeg', 512, 32, 32);
      insert into storage.objects values ('meal-photos', 'synthetic/a.jpg', '{"size":512}');
      insert into beast_achievements(user_id, achieved_on, protein_target, fat_target, carbs_target,
        protein_total, fat_total, carbs_total, message_key, motion, notification_shown_at, celebration_seen_at)
      values ('${a}', '${date}', 70, 20, 80, 72, 22, 90, 'fixture-message', 'curl', now(), now()),
             ('${a}', '2026-11-19', 70, 20, 80, 72, 22, 90, 'fixture-prior', 'curl', now(), null);
    `);
    fixtureBackup = await database.dumpDataDir();
  } finally {
    await database.close();
  }
}, 20_000);

beforeEach(async () => {
  pg = await PGlite.create({ extensions, loadDataDir: fixtureBackup });
  signedInUser = a;
  checkOrigin.mockReset();
  invalidate.mockReset();
});

afterEach(() => pg.close());

async function snapshot(db = pg) {
  return db.transaction(async (tx: Transaction) => {
    await tx.exec("set transaction isolation level repeatable read read only; set local timezone = 'UTC'; set local role meal_app");
    const values = async (name: string, query: string, params: string[] = []) =>
      digestRows(key, name, (await tx.query<{ owner: string | null; payload: string }>(query, params)).rows);
    const datasets: Record<string, Groups> = Object.fromEntries(await Promise.all(Object.entries(baselineQueries).map(
      async ([name, query]) => [name, await values(name, query)] as const
    )));
    datasets.streaks = await values("streaks", streakQuery, [date]);
    await tx.exec("reset role");
    for (const [name, query] of Object.entries(storageQueries)) datasets[name] = await values(name, query, ["meal-photos"]);
    return datasets;
  });
}

describe("Stage C-1.5 data preservation gate", () => {
  it("lists only the current user's organized foods and scopes official visibility", async () => {
    const list = async (user: string, view: "own" | "visible" | "hidden" | "trash", query = "") =>
      (await listOrganizedFoods(user, { view, state: "all", order: "name", query, page: 1 })).foods;
    expect((await list(a, "own")).map(food => food.id)).toEqual([customA]);
    expect((await list(b, "own")).map(food => food.id)).toEqual([customB]);
    expect(await list(a, "visible", "%")).toEqual([]);
    expect((await list(a, "visible", "official alias")).map(food => food.id)).toEqual([official]);
    await setFoodHidden(a, official, true);
    await archiveUserFood(a, customA);
    expect((await list(a, "hidden")).map(food => food.id)).toEqual([official]);
    expect((await list(b, "hidden"))).toEqual([]);
    expect((await list(a, "trash"))[0]).toMatchObject({ id: customA, state: "trash", isFavorite: true });
    expect(await list(b, "trash")).toEqual([]);
  });
  it("compares the full fixture deterministically and detects same-count nutrition and Storage changes", async () => {
    const before = await snapshot();
    expect(await snapshot()).toEqual(before);
    expect(Object.values(before.meals).map(group => group.count).sort()).toEqual([1, 3]);
    expect(before.missingPhotoObjects).toEqual({});
    expect(before.unreferencedPhotoObjects).toEqual({});
    await pg.query("update meal_items set calories = calories + 1 where user_id=$1 and eaten_on=$2", [a, date]);
    await pg.exec("delete from storage.objects where name='synthetic/a.jpg'");
    const after = await snapshot();
    expect(changedGroups(before.meals, after.meals)).toBe(1);
    expect(changedGroups(before.dailyNutrition, after.dailyNutrition)).toBe(1);
    expect(changedGroups(before.streaks, after.streaks)).toBe(0);
    expect(changedGroups(before.achievements, after.achievements)).toBe(0);
    expect(changedGroups(before.photos, after.photos)).toBe(0);
    expect(changedGroups(before.missingPhotoObjects, after.missingPhotoObjects)).toBe(1);
    expect(JSON.stringify(after)).not.toMatch(/Alpha food|synthetic\/a\.jpg|fixture-message/);
  });

  it("keeps recorded days and saved PFC achievements separate at a fixed date boundary", async () => {
    async function streaks(asOf: string) {
      const { rows } = await pg.query<{ owner: string; payload: string }>(streakQuery, [asOf]);
      return Object.fromEntries(rows.map(row => [row.owner, JSON.parse(row.payload)]));
    }
    expect(await streaks(date)).toEqual({ [a]: [2, 2, true, 2, true], [b]: [1, 1, true, 0, false] });
    expect(await streaks("2026-11-21")).toEqual({ [a]: [2, 2, false, 2, false], [b]: [1, 1, false, 0, false] });
    expect(await streaks("2026-11-22")).toEqual({ [a]: [2, 0, false, 0, false], [b]: [1, 0, false, 0, false] });
  });

  it("denies Data API roles on every application table even under permissive defaults", async () => {
    const { rows } = await pg.query(`
      select relname, role_name from pg_class
      cross join (values ('anon'), ('authenticated')) as roles(role_name)
      where relnamespace = 'public'::regnamespace and relkind = 'r'
        and (not relrowsecurity or has_table_privilege(role_name, oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE'))
    `);
    expect(rows).toEqual([]);
    const bucket = await pg.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id='meal-photos'");
    expect(bucket.rows).toEqual([{ public: false, file_size_limit: 1048576, allowed_mime_types: ["image/jpeg", "image/webp"] }]);
  });

  it("protects both users through real repository queries and grants", async () => {
    const before = await snapshot();
    expect(await getFoodForUser(customA, b)).toBeNull();
    expect((await searchFoods(b, "alpha food"))).toEqual([]);
    expect(await setFoodFavorite(b, customA, true)).toBe(false);
    expect((await archiveUserFood(b, customA)).archived).toBe(false);
    expect((await archiveUserFood(a, official)).archived).toBe(false);
    expect(await getMealTemplate(b, templateA)).toBeNull();
    expect(await getOwnedMealPhoto(b, date, "breakfast")).toBeNull();
    expect((await getDayMealItems(b, date)).map(item => item.foodName)).toEqual(["Beta food"]);
    expect(await getBeastHistory(a, date, date)).toMatchObject({
      totals: { proteinG: 22, fatG: 11, carbsG: 49 },
      recordStreak: 2, pfcStreak: 2, achievement: { proteinG: 72 },
    });
    expect((await getBeastHistory(b, date, date)).achievement).toBeNull();
    await expect(pg.transaction(async tx => {
      await tx.exec("set local role anon");
      return tx.query("select * from meal_items");
    })).rejects.toMatchObject({ code: "42501" });
    expect(await snapshot()).toEqual(before);
  });

  it("archives only the food state and preserves favorites, templates and every historical record", async () => {
    const before = await snapshot();
    const mealNutrition = await getBeastHistory(a, date, date);
    expect((await archiveUserFood(a, customA))).toMatchObject({ archived: true });
    const after = await snapshot();
    expect(Object.keys(before).filter(name => changedGroups(before[name], after[name]))).toEqual(["foods"]);
    expect(await getBeastHistory(a, date, date)).toEqual(mealNutrition);
    expect(await searchFoods(a, "alpha food")).toEqual([]);
    expect((await getFoodSearchIndex(a)).map(food => food.id)).not.toContain(customA);
    expect((await initialFoodSuggestions(a)).map(food => food.id)).not.toContain(customA);
    expect((await searchFoods(b, "official alias")).map(food => food.id)).toEqual([official]);
    expect((await archiveUserFood(a, customA)).archived).toBe(false);
    expect(await snapshot()).toEqual(after);
  });

  it("blocks the legacy archive transaction before any related deletion, including on a reused connection", async () => {
    const before = await snapshot();
    const legacyArchive = () => withDb(async sql => {
      // The first statement of the old archiveUserFood implementation. Without
      // its successful RETURNING row, the legacy follow-up deletes cannot run.
      const rows = await sql`update foods set deleted_at=now(),updated_at=now()
        where id=${customA} and owner_user_id=${a} and source_type='USER' and deleted_at is null returning id`;
      if (!rows.length) return;
      await sql`delete from food_favorites where user_id=${a} and food_id=${customA}`;
      await sql`delete from meal_template_items i using meal_templates t
        where i.food_id=${customA} and i.template_id=t.id and t.user_id=${a}`;
      await sql`delete from meal_templates t where t.id=${templateA} and t.user_id=${a}
        and not exists(select 1 from meal_template_items i where i.template_id=t.id)`;
    });
    await expect(legacyArchive()).rejects.toMatchObject({ code: "23514" });
    expect(await snapshot()).toEqual(before);
    expect(await archiveUserFood(a, customA)).toEqual({ archived: true });
    expect(await restoreUserFood(a, customA)).toBe(true);
    const afterRestore = await snapshot();
    expect(afterRestore).toEqual(before);
    await expect(legacyArchive()).rejects.toMatchObject({ code: "23514" });
    expect(await snapshot()).toEqual(afterRestore);
    // A marker for a different food must not approve this row.
    await expect(withDb(async sql => {
      await sql`select set_config('mealnote.food_trash_id', ${customB}, true)`;
      await sql`update foods set deleted_at=now() where id=${customA}`;
    })).rejects.toMatchObject({ code: "23514" });
    expect(await snapshot()).toEqual(before);
  });

  it("keeps ordinary daily photo and weight writes working with the archive guard", async () => {
    const before = await snapshot();
    const testDate = "2026-11-18";
    expect(await upsertDailyWeightForWritableDate(a, testDate, 70)).toBe(true);
    expect(await getDailyWeight(a, testDate)).toEqual({ weightKg: 70 });
    expect(await replaceMealPhotoForWritableDate({ userId:a, date:testDate, mealType:"lunch",
      objectPath:"synthetic/guard-test.jpg", mimeType:"image/jpeg", byteSize:256, width:32, height:32 })).toBeNull();
    expect(await getOwnedMealPhoto(a, testDate, "lunch")).toMatchObject({ objectPath:"synthetic/guard-test.jpg", byteSize:256 });
    expect(await getOwnedMealPhoto(b, testDate, "lunch")).toBeNull();
    expect(await deleteMealPhotoForWritableDate(a, testDate, "lunch")).toBe("synthetic/guard-test.jpg");
    expect(await deleteDailyWeightForWritableDate(a, testDate)).toBe(true);
    expect(await snapshot()).toEqual(before);
  });

  it("checks the comparison boundary for a reversible marker using fixture-only SQL", async () => {
    const before = await snapshot();
    await pg.transaction(async tx => {
      await tx.query("select set_config('mealnote.food_trash_id', $1, true)", [customA]);
      await tx.query("update foods set deleted_at=now() where id=$1", [customA]);
    });
    const after = await snapshot();
    expect(Object.keys(before).filter(name => changedGroups(before[name], after[name]))).toEqual(["foods"]);
    expect(await searchFoods(a, "alpha food")).toEqual([]);
    expect((await initialFoodSuggestions(a)).map(food => food.id)).not.toContain(customA);
    await pg.query("update foods set deleted_at=null where id=$1", [customA]);
    expect(await snapshot()).toEqual(before);
    expect((await searchFoods(a, "alpha food")).map(food => food.id)).toEqual([customA]);
    expect((await initialFoodSuggestions(a)).find(food => food.id === customA)?.isFavorite).toBe(true);
  });

  it("retains current request-token idempotency and can recover the original isolated DB fixture", async () => {
    const before = await snapshot();
    const input = {
      creationRequestId: randomUUID(), displayName: "One request", basisQuantity: 100,
      basisUnit: "g" as const, defaultUnit: "g" as const, calories: 50, proteinG: 2, fatG: 2, carbsG: 4,
    };
    const submit = () => withDb(sql => createUserFoodQuery(sql, a, input));
    const [[first], [retry]] = await Promise.all([submit(), submit()]);
    expect(first.id).toBe(retry.id);
    expect((await searchFoods(a, "one request")).map(food => food.id)).toEqual([first.id]);
    expect((await searchFoods(b, "one request"))).toEqual([]);
    expect(await snapshot()).not.toEqual(before);
    const recovered = await PGlite.create({ extensions, loadDataDir: fixtureBackup });
    try {
      expect(await snapshot(recovered)).toEqual(before);
    } finally {
      await recovered.close();
    }
  });

  it("hides official food only for the authenticated user across all food read paths", async () => {
    const before = await snapshot();
    expect(await setFoodHidden(a, official, true)).toBe("changed");
    expect(await getFoodForUser(official, a)).toBeNull();
    expect(await searchFoods(a, "official alias")).toEqual([]);
    expect((await initialFoodSuggestions(a)).map(food => food.id)).not.toContain(official);
    expect(searchFoodIndex(await getFoodSearchIndex(a), "official alias")).toEqual([]);
    expect((await searchFoods(b, "official alias")).map(food => food.id)).toEqual([official]);
    expect((await initialFoodSuggestions(b)).map(food => food.id)).toContain(official);
    expect(searchFoodIndex(await getFoodSearchIndex(b), "official alias").map(food => food.id)).toEqual([official]);
    expect(await setFoodFavorite(a, official, false)).toBe(false);
    expect(await snapshot()).toEqual(before);
    expect(await setFoodHidden(a, official, false)).toBe("changed");
    expect((await searchFoods(a, "official alias")).map(food => food.id)).toEqual([official]);
    expect(await snapshot()).toEqual(before);
  });

  it("retains saved snapshots and links for a newly registered food across hide, trash and restore", async () => {
    const [food] = await withDb(sql => createUserFoodQuery(sql, a, {
      creationRequestId: randomUUID(), displayName: "C2 preserved food", basisQuantity: 100,
      basisUnit: "g", defaultUnit: "g", calories: 160, proteinG: 31, fatG: 2, carbsG: 3,
    }));
    expect(await setFoodFavorite(a, food.id, true)).toBe(true);
    const foodSnapshot = snapshotFood(food);
    const { nutrition, weightG } = nutritionFromSnapshot(foodSnapshot, 150, "g");
    const originalDate = "2026-11-17";
    expect(await createMealItemForWritableDate({
      userId: a, eatenOn: originalDate, mealType: "lunch", creationRequestId: randomUUID(),
      foodId: food.id, foodName: food.displayName, snapshot: foodSnapshot,
      unit: "g", quantity: 150, weightG, ...nutrition,
    })).toBe(true);
    expect(await createTemplateFromMeal(a, originalDate, "lunch", "C2 new template")).toBe(true);
    const template = (await listMealTemplates(a)).find(t => t.name === "C2 new template")!;
    expect(await applyMealTemplate(a, template.id, date, "lunch", randomUUID()))
      .toEqual({ status: "applied_all", addedCount: 1 });
    const before = await snapshot();
    const history = await getDayMealItems(a, originalDate);
    expect(history[0]).toMatchObject({ foodName: food.displayName, quantity: 150, unit: "g", calories: 240, proteinG: 46.5, fatG: 3, carbsG: 4.5 });

    expect(await setFoodHidden(a, food.id, true)).toBe("changed");
    expect(await snapshot()).toEqual(before);
    expect(await archiveUserFood(a, food.id)).toEqual({ archived: true });
    expect(await restoreUserFood(b, food.id)).toBe(false);
    expect((await getFoodSearchIndex(a)).map(item => item.id)).not.toContain(food.id);
    expect(await setFoodFavorite(a, food.id, false)).toBe(false);
    const trashed = await snapshot();
    expect(Object.keys(before).filter(name => changedGroups(before[name], trashed[name]))).toEqual(["foods"]);
    expect(await setFoodHidden(a, food.id, false)).toBe("not_found");
    expect(await restoreUserFood(a, food.id)).toBe(true);
    expect(await snapshot()).toEqual(before);
    expect(await getDayMealItems(a, originalDate)).toEqual(history);
    expect(await getMealTemplate(a, template.id)).toEqual(template);
    // Restoring the row must not remove its pre-trash hidden preference.
    expect(await searchFoods(a, food.displayName)).toEqual([]);
    expect(await setFoodHidden(a, food.id, false)).toBe("changed");
    expect((await initialFoodSuggestions(a)).find(item => item.id === food.id)?.isFavorite).toBe(true);
    expect((await searchFoods(a, food.displayName)).map(item => item.id)).toEqual([food.id]);
    expect(await snapshot()).toEqual(before);
    // Deleting a saved meal remains an explicit, independent action.
    expect(await deleteMealItemForWritableDate(b, history[0].id)).toBe(false);
    expect(await deleteMealItemForWritableDate(a, history[0].id)).toBe(true);
    expect(await getFoodForUser(food.id, a)).toMatchObject({ id: food.id });
    expect(await getMealTemplate(a, template.id)).toEqual(template);
  });

  it("uses the session owner for mutations, checks origin and invalidates successful catalog changes", async () => {
    const before = await snapshot();
    signedInUser = b;
    expect(await organizeFood(customA, "hide", false)).toMatchObject({ status: "not_found" });
    expect(await organizeFood(customA, "trash", false)).toMatchObject({ status: "not_found" });
    expect(await organizeFood(customA, "restore", false)).toMatchObject({ status: "not_found" });
    expect(await snapshot()).toEqual(before);
    expect(invalidate).not.toHaveBeenCalled();
    signedInUser = a;
    checkOrigin.mockRejectedValueOnce(new Error("invalid origin"));
    await expect(organizeFood(customA, "hide", false)).rejects.toThrow("invalid origin");
    expect(await snapshot()).toEqual(before);
    expect(await organizeFood(customA, "hide", false)).toMatchObject({ status: "changed" });
    expect(await organizeFood(customA, "hide", false)).toMatchObject({ status: "unchanged" });
    expect(invalidate.mock.calls).toEqual([["/", "layout"]]);
    expect(await organizeFood(customA, "trash", false)).toMatchObject({ status: "changed" });
    expect(await organizeFood(customA, "restore", false)).toMatchObject({ status: "changed" });
    expect(invalidate).toHaveBeenCalledTimes(3);
    expect(await snapshot()).toEqual(before);
  });

  it("keeps repeated visibility, trash and restore requests idempotent", async () => {
    const before = await snapshot();
    const revision = async () => (await pg.query<{ value: string }>(
      "select food_catalog_revision::text value from users where id=$1", [a])).rows[0].value;
    expect((await Promise.all([setFoodHidden(a, customA, true), setFoodHidden(a, customA, true)])).sort())
      .toEqual(["changed", "unchanged"]);
    expect(await revision()).toBe("1");
    expect((await Promise.all([archiveUserFood(a, customA), archiveUserFood(a, customA)])).filter(r => r.archived)).toHaveLength(1);
    expect(await revision()).toBe("2");
    expect((await Promise.all([restoreUserFood(a, customA), restoreUserFood(a, customA)])).filter(Boolean)).toHaveLength(1);
    expect(await revision()).toBe("3");
    expect(await getFoodForUser(customA, a)).toBeNull();
    expect(await snapshot()).toEqual(before);
  });

  it("stores confirmation preferences independently only after a successful operation", async () => {
    const prefs = async (id: string) => (await pg.query<{ hide: boolean; trash: boolean }>(`
      select skip_food_hide_confirmation hide, skip_food_trash_confirmation trash from users where id=$1`, [id])).rows[0];
    expect(await prefs(a)).toEqual({ hide: false, trash: false });
    signedInUser = b;
    expect(await organizeFood(customA, "hide", true)).toMatchObject({ status: "not_found" });
    expect(await prefs(b)).toEqual({ hide: false, trash: false });
    signedInUser = a;
    expect(await organizeFood(official, "trash", true)).toMatchObject({ status: "not_found" });
    expect(await organizeFood(customA, "hide", false)).toMatchObject({ status: "changed" });
    expect(await organizeFood(customA, "hide", true)).toMatchObject({ status: "unchanged" });
    expect(await prefs(a)).toEqual({ hide: false, trash: false });
    expect(await organizeFood(official, "hide", true)).toMatchObject({ status: "changed" });
    expect(await prefs(a)).toEqual({ hide: true, trash: false });
    expect(await organizeFood(customA, "trash", true)).toMatchObject({ status: "changed" });
    expect(await prefs(a)).toEqual({ hide: true, trash: true });
    expect(await resetFoodConfirmation("hide")).toBe(true);
    expect(await prefs(a)).toEqual({ hide: false, trash: true });
    expect(await prefs(b)).toEqual({ hide: false, trash: false });
  });

  it("undoes only the latest catalog revision and preserves data and the pre-trash hidden preference", async () => {
    const before = await snapshot();
    const first = await organizeFood(customA, "hide", false);
    if (first.status !== "changed") throw new Error("fixture did not hide");
    const second = await organizeFood(customA, "trash", true);
    if (second.status !== "changed") throw new Error("fixture was not archived");
    expect(await undoFoodOrganization(customA, "hide", first.revision)).toMatchObject({ status: "not_found" });
    signedInUser = b;
    expect(await undoFoodOrganization(customA, "trash", second.revision)).toMatchObject({ status: "not_found" });
    signedInUser = a;
    expect(await undoFoodOrganization(customA, "trash", second.revision)).toMatchObject({ status: "changed" });
    expect(await undoFoodOrganization(customA, "trash", second.revision)).toMatchObject({ status: "stale" });
    expect(await getFoodForUser(customA, a)).toBeNull();
    expect(await snapshot()).toEqual(before);
    const shown = await organizeFood(customA, "show", false);
    if (shown.status !== "changed") throw new Error("fixture was not shown");
    expect(await organizeFood(official, "hide", false)).toMatchObject({ status: "changed" });
    expect(await undoFoodOrganization(customA, "show", shown.revision)).toMatchObject({ status: "stale" });
    expect(await getFoodForUser(customA, a)).toMatchObject({ id: customA });
    expect(await snapshot()).toEqual(before);
  });
});
