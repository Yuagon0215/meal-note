// Each projection freezes the fields that must survive an application migration.
// Only the keyed digests of these rows are written by the capture command.
export const baselineQueries = {
  users: `select id owner, jsonb_build_array(id, beast_mode_enabled, daily_protein_target,
    daily_fat_target, daily_carbs_target, disabled_at)::text payload from users order by id`,
  meals: `select user_id owner, jsonb_build_array(id, eaten_on, meal_type, food_id,
    food_name_snapshot, food_snapshot, quantity, unit, weight_g, calories, protein_g, fat_g, carbs_g,
    source_template_id, source_template_item_id, template_application_id, copy_operation_id,
    created_at, updated_at)::text payload
    from meal_items order by user_id, eaten_on, meal_type collate "C", id`,
  dailyNutrition: `select user_id owner, jsonb_build_array(eaten_on, count(*), sum(calories),
    sum(protein_g), sum(fat_g), sum(carbs_g))::text payload
    from meal_items group by user_id, eaten_on order by user_id, eaten_on`,
  foods: `select owner_user_id owner, jsonb_build_array(id, source_food_id, source_type,
    source_code, source_version, official_name, display_name, normalized_display_name,
    normalized_official_name, category, subcategory, food_state, nutrition_basis_quantity,
    nutrition_basis_unit, default_unit, grams_per_unit, calories, protein_g, fat_g, carbs_g,
    nutrition_metadata, is_featured, search_priority, deleted_at)::text payload
    from foods order by owner_user_id nulls first, id`,
  foodAliases: `select f.owner_user_id owner, jsonb_build_array(a.food_id, a.alias, a.normalized_alias)::text payload
    from food_aliases a join foods f on f.id = a.food_id
    order by f.owner_user_id nulls first, a.food_id, a.normalized_alias collate "C"`,
  favorites: `select user_id owner, jsonb_build_array(food_id, created_at)::text payload
    from food_favorites order by user_id, food_id`,
  recentUsage: `select user_id owner, jsonb_build_array(food_id, quantity, unit, count(*), max(created_at))::text payload
    from meal_items where food_id is not null group by user_id, food_id, quantity, unit
    order by user_id, food_id, quantity, unit collate "C"`,
  templates: `select user_id owner, jsonb_build_array(id, name, created_at, updated_at)::text payload
    from meal_templates order by user_id, id`,
  templateItems: `select t.user_id owner, jsonb_build_array(i.id, i.template_id, i.food_id,
    i.food_name_snapshot, i.food_snapshot, i.quantity, i.unit, i.sort_order)::text payload
    from meal_template_items i join meal_templates t on t.id = i.template_id
    order by t.user_id, i.template_id, i.sort_order, i.id`,
  photos: `select user_id owner, jsonb_build_array(eaten_on, meal_type, object_path,
    mime_type, byte_size, width, height, created_at, updated_at)::text payload
    from meal_photos order by user_id, eaten_on, meal_type collate "C"`,
  photoReferences: `select user_id owner, jsonb_build_array(object_path)::text payload
    from public.meal_photos order by user_id, object_path collate "C"`,
  achievements: `select user_id owner, jsonb_build_array(id, achieved_on, protein_target, fat_target,
    carbs_target, protein_total, fat_total, carbs_total, message_key, motion,
    notification_shown_at, celebration_seen_at, created_at)::text payload
    from beast_achievements order by user_id, achieved_on`,
} as const;

export const streakQuery = `with dates as (
  select distinct user_id, eaten_on recorded_date, 'record' kind from meal_items where eaten_on <= $1::date
  union all
  select user_id, achieved_on, 'pfc' from beast_achievements where achieved_on <= $1::date
), ranked as (
  select *, max(recorded_date) over w latest, row_number() over w n
  from dates window w as (partition by user_id, kind order by recorded_date desc
    rows between unbounded preceding and unbounded following)
), streaks as (
  select user_id, kind, count(*) total, max(latest) last_day,
    count(*) filter (where latest >= $1::date - 1 and latest - recorded_date = n - 1) streak
  from ranked group by user_id, kind
)
select u.id owner, jsonb_build_array(
  coalesce(r.total, 0), coalesce(r.streak, 0), coalesce(r.last_day = $1::date, false),
  coalesce(p.streak, 0), coalesce(p.last_day = $1::date, false)
)::text payload
from users u left join streaks r on r.user_id = u.id and r.kind = 'record'
left join streaks p on p.user_id = u.id and p.kind = 'pfc' order by u.id`;

// Run separately with an explicitly supplied Storage catalogue reader.
// This checks references and catalogue rows, without downloading photo bytes.
export const storageQueries = {
  storageObjects: `select p.user_id owner, jsonb_build_array(o.name, o.metadata)::text payload
    from storage.objects o left join public.meal_photos p on p.object_path = o.name
    where o.bucket_id = $1 order by p.user_id nulls first, o.name collate "C"`,
  missingPhotoObjects: `select p.user_id owner, jsonb_build_array(p.object_path)::text payload
    from public.meal_photos p where not exists (
      select 1 from storage.objects o where o.bucket_id = $1 and o.name = p.object_path
    ) order by p.user_id, p.object_path collate "C"`,
  unreferencedPhotoObjects: `select null::uuid owner, jsonb_build_array(o.name)::text payload
    from storage.objects o where o.bucket_id = $1 and not exists (
      select 1 from public.meal_photos p where p.object_path = o.name
    ) order by o.name collate "C"`,
} as const;
