import "server-only";
import type postgres from "postgres";
import { withDb } from "@/lib/db";
import { normalizeFoodSearch } from "@/lib/search-normalization";
import type { CatalogOperation, CatalogState, CatalogView, ConfirmedCatalogOperation } from "@/lib/food-organization";
import type { FoodUnit } from "@/lib/food-units";
import { hasCompleteNutrition, type CompleteFood, type Food, type FoodSearchIndexEntry, type FoodSuggestion, type FoodSuggestionGroup, type FrequentAmount } from "@/types/domain";

const selectFood = `f.id, f.owner_user_id as "ownerUserId", f.source_food_id as "sourceFoodId",
  f.source_type as "sourceType", f.source_code as "sourceCode", f.source_version as "sourceVersion",
  f.official_name as "officialName", f.display_name as "displayName", f.category, f.food_state as "foodState",
  f.nutrition_basis_quantity::float8 as "basisQuantity",
  f.nutrition_basis_unit as "basisUnit", f.default_unit as "defaultUnit", f.grams_per_unit::float8 as "gramsPerUnit",
  f.calories::float8, f.protein_g::float8 as "proteinG", f.fat_g::float8 as "fatG", f.carbs_g::float8 as "carbsG",
  f.is_featured as "isFeatured"`;

function escapedLike(value: string): string { return value.replace(/[\\%_]/g, "\\$&"); }
function includeFixtures(): boolean { return process.env.INCLUDE_DEVELOPMENT_FIXTURES === "true"; }

function visibleFood(userParameter: "$1" | "$2") {
  return `f.deleted_at is null and not exists (
    select 1 from food_hidden_by_user h where h.user_id = ${userParameter} and h.food_id = f.id
  )`;
}

export type CreateUserFoodInput = {
  creationRequestId:string;
  displayName:string;
  basisQuantity:number;
  basisUnit:FoodUnit;
  defaultUnit:FoodUnit;
  gramsPerUnit?:number | "";
  calories:number;
  proteinG:number;
  fatG:number;
  carbsG:number;
};

export function createUserFoodQuery(sql:postgres.TransactionSql,userId:string,input:CreateUserFoodInput):Promise<CompleteFood[]> {
  return sql<CompleteFood[]>`insert into foods as f
    (owner_user_id,source_type,creation_request_id,display_name,normalized_display_name,nutrition_basis_quantity,
      nutrition_basis_unit,default_unit,grams_per_unit,calories,protein_g,fat_g,carbs_g)
    values (${userId},'USER',${input.creationRequestId},${input.displayName},${normalizeFoodSearch(input.displayName)},${input.basisQuantity},
      ${input.basisUnit},${input.defaultUnit},${input.gramsPerUnit || null},${input.calories},${input.proteinG},${input.fatG},${input.carbsG})
    on conflict (owner_user_id,creation_request_id) where owner_user_id is not null and creation_request_id is not null
    do update set creation_request_id=excluded.creation_request_id
    returning f.id,f.owner_user_id as "ownerUserId",f.source_food_id as "sourceFoodId",f.source_type as "sourceType",
      f.source_code as "sourceCode",f.source_version as "sourceVersion",f.official_name as "officialName",f.display_name as "displayName",
      f.category,f.food_state as "foodState",f.nutrition_basis_quantity::float8 as "basisQuantity",f.nutrition_basis_unit as "basisUnit",
      f.default_unit as "defaultUnit",f.grams_per_unit::float8 as "gramsPerUnit",f.calories::float8,f.protein_g::float8 as "proteinG",
      f.fat_g::float8 as "fatG",f.carbs_g::float8 as "carbsG",f.is_featured as "isFeatured"`;
}

export const FOOD_SEARCH_SQL = `select ${selectFood} from foods f
  where ${visibleFood("$1")}
    and (f.owner_user_id = $1 or f.source_type = 'MEXT' or ($6 and f.source_type = 'DEVELOPMENT_FIXTURE'))
    and (($2 = '' and (f.owner_user_id = $1 or f.is_featured)) or ($2 <> '' and (
      f.normalized_display_name like $3 escape '\\'
      or f.normalized_display_name like $4 escape '\\'
      or f.normalized_official_name like $4 escape '\\'
      or exists (select 1 from food_aliases a where a.food_id=f.id and a.normalized_alias like $4 escape '\\')
    )))
  order by case
    when $2 <> '' and f.normalized_display_name = $2 then 0
    when $2 <> '' and exists (select 1 from food_aliases a where a.food_id=f.id and a.normalized_alias = $2) then 1
    when f.is_featured then 2
    when $2 <> '' and f.normalized_display_name like $3 escape '\\' then 3
    when $2 <> '' and exists (select 1 from food_aliases a where a.food_id=f.id and a.normalized_alias like $3 escape '\\') then 4
    when $2 <> '' and f.normalized_display_name like $4 escape '\\' then 5
    when $2 <> '' and f.normalized_official_name like $4 escape '\\' then 6
    else 7 end,
    (f.owner_user_id = $1) desc, f.search_priority desc, f.display_name, f.source_code
  limit $5`;

export async function searchFoods(userId: string, query = "", limit = 20): Promise<Food[]> {
  return withDb((sql) => searchFoodsQuery(sql, userId, query, limit));
}

function searchFoodsQuery(sql: postgres.TransactionSql, userId: string, query = "", limit = 20): Promise<Food[]> {
  const normalized = normalizeFoodSearch(query);
  const prefix = `${escapedLike(normalized)}%`;
  const partial = `%${escapedLike(normalized)}%`;
  const safeLimit = Math.max(1, Math.min(limit, 30));
  return sql.unsafe<Food[]>(FOOD_SEARCH_SQL, [userId, normalized, prefix, partial, safeLimit, includeFixtures()]);
}

export const listFoods = searchFoods;

export const ORGANIZATION_PAGE_SIZE = 24;

type OrganizationRow = Food & { state: CatalogState; isFavorite: boolean };

export function listOrganizedFoods(userId: string, options: {
  view: CatalogView; state: CatalogState | "all"; order: "name" | "recent"; query: string; page: number;
}) {
  const name = escapedLike(normalizeFoodSearch(options.query));
  const offset = (options.page - 1) * ORGANIZATION_PAGE_SIZE;
  return withDb(async sql => {
    const rows = await sql.unsafe<OrganizationRow[]>(`select ${selectFood},
      s.state, exists(select 1 from food_favorites ff where ff.user_id=$1 and ff.food_id=f.id) as "isFavorite"
      from foods f left join food_hidden_by_user h on h.user_id=$1 and h.food_id=f.id
      cross join lateral (select case when f.deleted_at is not null then 'trash'
        when h.food_id is not null then 'hidden' else 'visible' end as state) s
      where ((f.source_type='USER' and f.owner_user_id=$1)
        or (f.source_type='MEXT' and f.owner_user_id is null and f.deleted_at is null))
      and (($2='own' and f.owner_user_id=$1 and ($3='all' or s.state=$3)) or ($2<>'own' and s.state=$2))
      and ($4='' or f.normalized_display_name like $5 escape '\\'
        or f.normalized_official_name like $5 escape '\\'
        or exists (select 1 from food_aliases a where a.food_id=f.id and a.normalized_alias like $5 escape '\\'))
      order by case when $6='recent' then coalesce(f.deleted_at, h.hidden_at, f.created_at) end desc,
        f.normalized_display_name, f.id
      limit $7 offset $8`, [
      userId, options.view, options.state, name, `%${name}%`, options.order, ORGANIZATION_PAGE_SIZE + 1, offset,
    ]);
    return { foods: rows.slice(0, ORGANIZATION_PAGE_SIZE), hasNext: rows.length > ORGANIZATION_PAGE_SIZE };
  });
}

async function decorateSuggestions(sql: postgres.TransactionSql, userId: string, foods: CompleteFood[], groups: Map<string, FoodSuggestionGroup>): Promise<FoodSuggestion[]> {
  if (!foods.length) return [];
  const ids = foods.map((food) => food.id);
  const favorites = await sql<Array<{ foodId: string }>>`select food_id as "foodId" from food_favorites where user_id=${userId} and food_id = any(${ids})`;
  const amounts = await sql<Array<{ foodId: string; quantity: number; unit: string }>>`select food_id as "foodId", quantity::float8, unit
      from (select food_id, quantity, unit, count(*) as uses, max(created_at) as last_used,
        row_number() over (partition by food_id order by count(*) desc, max(created_at) desc) as rank
        from meal_items where user_id=${userId} and food_id = any(${ids}) group by food_id, quantity, unit) ranked where rank <= 3`;
  const favoriteIds = new Set(favorites.map((row) => row.foodId));
  const amountMap = new Map<string, FrequentAmount[]>();
  for (const amount of amounts) amountMap.set(amount.foodId, [...(amountMap.get(amount.foodId) ?? []), { quantity: amount.quantity, unit: amount.unit }]);
  return foods.map((food) => ({ ...food, isFavorite: favoriteIds.has(food.id), suggestionGroup: groups.get(food.id) ?? "search", frequentAmounts: amountMap.get(food.id) ?? [] }));
}

export function initialFoodSuggestionsQuery(sql: postgres.TransactionSql, userId: string): Promise<FoodSuggestion[]> {
  return sql.unsafe<FoodSuggestion[]>(`with
    favorite_candidates as (
      select ff.food_id, 1 as group_priority, row_number() over(order by ff.created_at desc) as group_rank
      from food_favorites ff join foods f on f.id=ff.food_id
      where ff.user_id=$1 and ${visibleFood("$1")} and (f.owner_user_id is null or f.owner_user_id=$1)
      order by ff.created_at desc limit 12
    ), recent_candidates as (
      select mi.food_id, 2 as group_priority, row_number() over(order by max(mi.created_at) desc) as group_rank
      from meal_items mi join foods f on f.id=mi.food_id
      where mi.user_id=$1 and ${visibleFood("$1")} and (f.owner_user_id is null or f.owner_user_id=$1)
      group by mi.food_id order by max(mi.created_at) desc limit 12
    ), featured_candidates as (
      select f.id as food_id, 3 as group_priority, row_number() over(order by f.search_priority desc, f.display_name) as group_rank
      from foods f where ${visibleFood("$1")} and f.is_featured and (f.owner_user_id is null or f.owner_user_id=$1)
      order by f.search_priority desc, f.display_name limit 13
    ), candidates as (
      select * from favorite_candidates union all select * from recent_candidates union all select * from featured_candidates
    ), ranked as (
      select distinct on(food_id) food_id,group_priority,group_rank from candidates order by food_id,group_priority
    )
    select ${selectFood},
      exists(select 1 from food_favorites ff where ff.user_id=$1 and ff.food_id=f.id) as "isFavorite",
      case r.group_priority when 1 then 'favorite' when 2 then 'recent' else 'featured' end as "suggestionGroup",
      coalesce((select jsonb_agg(jsonb_build_object('quantity',amount.quantity::float8,'unit',amount.unit) order by amount.rank)
        from (select mi.quantity,mi.unit,row_number() over(order by count(*) desc,max(mi.created_at) desc) as rank
          from meal_items mi where mi.user_id=$1 and mi.food_id=f.id group by mi.quantity,mi.unit) amount
        where amount.rank<=3),'[]'::jsonb) as "frequentAmounts"
    from ranked r join foods f on f.id=r.food_id
    where f.calories is not null and f.protein_g is not null and f.fat_g is not null and f.carbs_g is not null
    order by r.group_priority,r.group_rank`, [userId]);
}

export async function initialFoodSuggestions(userId: string): Promise<FoodSuggestion[]> {
  return withDb((sql) => initialFoodSuggestionsQuery(sql, userId));
}

export async function searchFoodSuggestions(userId: string, query: string, limit = 20): Promise<FoodSuggestion[]> {
  return withDb(async (sql) => {
    const foods = (await searchFoodsQuery(sql, userId, query, limit)).filter(hasCompleteNutrition);
    return decorateSuggestions(sql, userId, foods, new Map());
  });
}

export const FOOD_INDEX_SQL = `select ${selectFood},
      f.normalized_display_name as "normalizedDisplayName",
      f.normalized_official_name as "normalizedOfficialName",
      f.search_priority as "searchPriority",
      coalesce((select jsonb_agg(a.normalized_alias order by a.normalized_alias) from food_aliases a where a.food_id=f.id),'[]'::jsonb) as "normalizedAliases",
      exists(select 1 from food_favorites ff where ff.user_id=$1 and ff.food_id=f.id) as "isFavorite",
      'search' as "suggestionGroup",
      coalesce((select jsonb_agg(jsonb_build_object('quantity',amount.quantity::float8,'unit',amount.unit) order by amount.rank)
        from (select mi.quantity,mi.unit,row_number() over(order by count(*) desc,max(mi.created_at) desc) as rank
          from meal_items mi where mi.user_id=$1 and mi.food_id=f.id group by mi.quantity,mi.unit) amount
        where amount.rank<=3),'[]'::jsonb) as "frequentAmounts"
    from foods f
    where ${visibleFood("$1")}
      and (f.owner_user_id=$1 or f.source_type='MEXT' or ($2 and f.source_type='DEVELOPMENT_FIXTURE'))
      and f.calories is not null and f.protein_g is not null and f.fat_g is not null and f.carbs_g is not null
    order by f.search_priority desc,f.display_name,f.source_code`;

export async function getFoodSearchIndex(userId: string): Promise<FoodSearchIndexEntry[]> {
  return withDb((sql) => sql.unsafe<FoodSearchIndexEntry[]>(FOOD_INDEX_SQL, [userId, includeFixtures()]));
}

export async function setFoodFavorite(userId: string, foodId: string, favorite: boolean): Promise<boolean> {
  return withDb(async (sql) => {
    const available = await sql.unsafe(`select f.id from foods f
      where f.id=$1 and ${visibleFood("$2")} and (f.owner_user_id is null or f.owner_user_id=$2)
      for no key update of f`, [foodId, userId]);
    if (!available.length) return false;
    if (!favorite) {
      await sql`delete from food_favorites where user_id=${userId} and food_id=${foodId}`;
      return true;
    }
    const rows = await sql`insert into food_favorites(user_id,food_id)
      select ${userId},f.id from foods f
      where f.id=${foodId} and f.deleted_at is null and (f.owner_user_id is null or f.owner_user_id=${userId})
        and f.calories is not null and f.protein_g is not null and f.fat_g is not null and f.carbs_g is not null
      on conflict do nothing returning food_id`;
    if (rows.length) return true;
    const existing = await sql`select 1 from food_favorites where user_id=${userId} and food_id=${foodId}`;
    return existing.length === 1;
  });
}

export async function getFoodForUser(foodId: string, userId: string): Promise<Food | null> {
  const rows = await withDb((sql) => sql.unsafe<Food[]>(`select ${selectFood} from foods f
    where f.id = $1 and ${visibleFood("$2")} and (f.owner_user_id is null or f.owner_user_id = $2) limit 1`, [foodId, userId]));
  return rows[0] ?? null;
}

export type CatalogMutation =
  | { status: "changed"; revision: string }
  | { status: "unchanged" | "not_found" | "stale" };

export async function getEditableUserFood(foodId: string, userId: string): Promise<Food | null> {
  const rows = await withDb(sql => sql.unsafe<Food[]>(`select ${selectFood} from foods f
    where f.id=$1 and f.owner_user_id=$2 and f.source_type='USER' and f.deleted_at is null`, [foodId, userId]));
  return rows[0] ?? null;
}

export function mutateFoodCatalog(userId: string, foodId: string, operation: CatalogOperation, options?: {
  skipConfirmation?: boolean; expectedRevision?: string;
}): Promise<CatalogMutation> {
  return withDb(async sql => {
    const visibilityOnly = operation === "hide" || operation === "show";
    // This lock serializes food state changes while remaining compatible with
    // the foreign-key locks taken by saved meals and templates.
    const [food] = await sql<{ trashed: boolean }[]>`
      select deleted_at is not null as trashed from foods where id=${foodId} and (
        (source_type='USER' and owner_user_id=${userId}) or
        (${visibilityOnly} and source_type='MEXT' and owner_user_id is null)
      ) for no key update`;
    if (!food || (visibilityOnly && food.trashed)) return { status: "not_found" };

    if (options?.expectedRevision !== undefined) {
      const [user] = await sql<{ revision: string }[]>`
        select food_catalog_revision::text revision from users where id=${userId} for no key update`;
      if (user?.revision !== options.expectedRevision) return { status: "stale" };
    }

    if (visibilityOnly) {
      const rows = operation === "hide"
        ? await sql`insert into food_hidden_by_user(user_id, food_id) values(${userId},${foodId})
            on conflict do nothing returning food_id`
        : await sql`delete from food_hidden_by_user where user_id=${userId} and food_id=${foodId} returning food_id`;
      if (!rows.length) return { status: "unchanged" };
    } else {
      const trashed = operation === "trash";
      if (food.trashed === trashed) return { status: "unchanged" };
      // Transaction-local compatibility marker for migration 0016. Old builds
      // cannot reach their destructive related-row deletes; ownership is checked above.
      if (trashed) await sql`select set_config('mealnote.food_trash_id', ${foodId}, true)`;
      await sql`update foods set deleted_at=case when ${trashed} then now() else null end, updated_at=now()
        where id=${foodId} and owner_user_id=${userId} and source_type='USER'`;
    }

    const remember = options?.skipConfirmation === true && options.expectedRevision === undefined;
    const [user] = await sql<{ revision: string }[]>`update users
      set food_catalog_revision=food_catalog_revision+1,
        skip_food_hide_confirmation=skip_food_hide_confirmation or ${remember && operation === "hide"},
        skip_food_trash_confirmation=skip_food_trash_confirmation or ${remember && operation === "trash"}
      where id=${userId}
      returning food_catalog_revision::text revision`;
    return { status: "changed", revision: user.revision };
  });
}

export async function setFoodHidden(userId: string, foodId: string, hidden: boolean): Promise<"changed" | "unchanged" | "not_found"> {
  const { status } = await mutateFoodCatalog(userId, foodId, hidden ? "hide" : "show");
  return status === "stale" ? "not_found" : status;
}

export async function archiveUserFood(userId: string, foodId: string): Promise<{ archived: boolean }> {
  return { archived: (await mutateFoodCatalog(userId, foodId, "trash")).status === "changed" };
}

export async function restoreUserFood(userId: string, foodId: string): Promise<boolean> {
  return (await mutateFoodCatalog(userId, foodId, "restore")).status === "changed";
}

export async function requireFoodConfirmation(userId: string, operation: ConfirmedCatalogOperation) {
  await withDb(sql => operation === "hide"
    ? sql`update users set skip_food_hide_confirmation=false where id=${userId}`
    : sql`update users set skip_food_trash_confirmation=false where id=${userId}`);
}
