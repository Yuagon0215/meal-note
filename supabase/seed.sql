-- Development fixtures only. These are not MEXT production nutrition data.
insert into foods (owner_user_id, source_type, source_version, display_name, normalized_display_name, category, food_state,
  nutrition_basis_quantity, nutrition_basis_unit, default_unit, grams_per_unit, calories, protein_g, fat_g, carbs_g,
  is_featured, search_priority)
values
  (null, 'DEVELOPMENT_FIXTURE', 'milestone-1', '白米', '白米', '穀類', '炊飯後', 100, 'g', 'g', null, 168, 2.5, 0.3, 37.1, true, 100),
  (null, 'DEVELOPMENT_FIXTURE', 'milestone-1', '卵', '卵', '卵類', null, 100, 'g', '個', 50, 151, 12.3, 10.3, 0.3, true, 90),
  (null, 'DEVELOPMENT_FIXTURE', 'milestone-1', 'テスト食品A', 'テスト食品a', 'テスト', null, 100, 'g', 'g', null, 100, 10, 5, 20, true, 200)
on conflict do nothing;
