-- RLS is a second boundary. Remove default Data API grants on early tables too.
revoke all on table public.users, public.sessions, public.foods, public.meal_items,
  public.food_aliases, public.food_favorites, public.meal_templates, public.meal_template_items
from public, anon, authenticated;
