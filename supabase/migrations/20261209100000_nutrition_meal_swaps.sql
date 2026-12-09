-- Meal swaps: a meal can be eaten on another date, in another slot (meal type), than its own.
-- served_on/served_as are null while the meal stays in its own slot. A slot is (date, meal type).
alter table public.nutrition_meals
  add column served_on date,
  add column served_as text check (
    served_as in ('early_morning', 'breakfast', 'mid_morning', 'lunch', 'evening_snack', 'dinner', 'bedtime')
  ),
  add constraint nutrition_meals_served_pair check ((served_on is null) = (served_as is null));

create index nutrition_meals_served_on_idx on public.nutrition_meals (served_on) where served_on is not null;

grant update (served_on, served_as) on public.nutrition_meals to authenticated;

-- The meal filling a slot: one served into it, else the date's own meal of that type unless it
-- was moved elsewhere. Null when the slot is empty.
create or replace function public.nutrition_slot_meal(p_date date, p_slot text)
returns uuid
language sql
stable
set search_path = public
as $$
  select coalesce(
    (select m.id from nutrition_meals m where m.served_on = p_date and m.served_as = p_slot limit 1),
    (select m.id from nutrition_meals m join nutrition_days d on d.id = m.day_id
      where d.plan_date = p_date and m.meal_type = p_slot and m.served_on is null limit 1)
  );
$$;

-- Serves a meal in a slot (p_date null: back to its own slot). Runs as the caller, so only the
-- owner gets past the row policies. A meal served there before goes back to its own day; the
-- date's own meal is left as is and shows as swapped out.
create or replace function public.swap_meal(p_meal_id uuid, p_date date, p_slot text)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_meal nutrition_meals;
  v_own_date date;
  v_occupant nutrition_meals;
begin
  select m.* into v_meal from nutrition_meals m where m.id = p_meal_id for update;
  if not found then
    raise exception 'Unknown meal';
  end if;
  if v_meal.eaten_at is not null then
    raise exception 'This meal is already eaten';
  end if;

  if p_date is null then
    update nutrition_meals set served_on = null, served_as = null where id = p_meal_id;
    return;
  end if;
  if p_slot is null then
    raise exception 'Pick a meal slot';
  end if;

  perform pg_advisory_xact_lock(hashtext('nutrition_day:' || p_date));

  select m.* into v_occupant from nutrition_meals m where m.id = nutrition_slot_meal(p_date, p_slot);
  if found and v_occupant.id <> p_meal_id then
    if v_occupant.eaten_at is not null then
      raise exception 'That meal is already eaten';
    end if;
    if v_occupant.served_on is not null then
      update nutrition_meals set served_on = null, served_as = null where id = v_occupant.id;
    end if;
  end if;

  select d.plan_date into v_own_date from nutrition_days d where d.id = v_meal.day_id;
  if p_date = v_own_date and p_slot = v_meal.meal_type then
    update nutrition_meals set served_on = null, served_as = null where id = p_meal_id;
  else
    update nutrition_meals set served_on = p_date, served_as = p_slot where id = p_meal_id;
  end if;
end;
$$;

-- Follows another day: each uneaten meal of p_source is served in its meal type's slot on
-- p_date, except slots already eaten there.
create or replace function public.follow_day(p_source date, p_date date)
returns void
language plpgsql
set search_path = public
as $$
declare
  v record;
  v_occupant_eaten timestamptz;
begin
  if p_source = p_date then
    raise exception 'Pick a different day';
  end if;
  perform pg_advisory_xact_lock(hashtext('nutrition_day:' || p_date));

  for v in
    select m.id, m.meal_type from nutrition_meals m join nutrition_days d on d.id = m.day_id
    where d.plan_date = p_source and m.eaten_at is null
    order by m.position
  loop
    select m.eaten_at into v_occupant_eaten from nutrition_meals m
    where m.id = nutrition_slot_meal(p_date, v.meal_type);
    if v_occupant_eaten is null then
      perform swap_meal(v.id, p_date, v.meal_type);
    end if;
    v_occupant_eaten := null;
  end loop;
end;
$$;

revoke all on function public.nutrition_slot_meal(date, text) from public, anon;
revoke all on function public.swap_meal(uuid, date, text) from public, anon;
revoke all on function public.follow_day(date, date) from public, anon;
grant execute on function public.nutrition_slot_meal(date, text) to authenticated;
grant execute on function public.swap_meal(uuid, date, text) to authenticated;
grant execute on function public.follow_day(date, date) to authenticated;

-- Re-sending a plan keeps swaps the way it keeps ticks: by meal type.
create or replace function public.save_nutrition_day(p_day jsonb, p_meals jsonb)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date := (p_day ->> 'plan_date')::date;
  v_old jsonb;
  v_day_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('nutrition_day:' || v_date));

  insert into nutrition_dishes (name, category)
  select distinct on (lower(item ->> 'dish')) item ->> 'dish', item ->> 'category'
  from jsonb_array_elements(p_meals) meal
  cross join lateral jsonb_array_elements(meal -> 'items') item
  where coalesce(item ->> 'dish', '') <> ''
  on conflict ((lower(name))) do nothing;

  select coalesce(jsonb_agg(jsonb_build_object(
           'meal_type', o.meal_type, 'nth', o.nth, 'eaten_at', o.eaten_at,
           'served_on', o.served_on, 'served_as', o.served_as)), '[]')
    into v_old
  from (
    select m.meal_type, m.eaten_at, m.served_on, m.served_as,
           row_number() over (partition by m.meal_type order by m.position) as nth
    from nutrition_meals m
    join nutrition_days d on d.id = m.day_id
    where d.plan_date = v_date
  ) o;

  delete from nutrition_days where plan_date = v_date;

  insert into nutrition_days (
    plan_date, day_number, calories, protein_g, carbs_g, fat_g, fiber_g,
    stated_calories, stated_protein_g, guidelines, raw_text, telegram_message_id
  ) values (
    v_date,
    (p_day ->> 'day_number')::int,
    (p_day ->> 'calories')::int,
    (p_day ->> 'protein_g')::numeric,
    (p_day ->> 'carbs_g')::numeric,
    (p_day ->> 'fat_g')::numeric,
    (p_day ->> 'fiber_g')::numeric,
    (p_day ->> 'stated_calories')::int,
    (p_day ->> 'stated_protein_g')::numeric,
    coalesce(array(select jsonb_array_elements_text(p_day -> 'guidelines')), '{}'),
    p_day ->> 'raw_text',
    (p_day ->> 'telegram_message_id')::bigint
  )
  returning id into v_day_id;

  insert into nutrition_meals (
    day_id, meal_type, label, time_window, position,
    calories, protein_g, carbs_g, fat_g, fiber_g, items, eaten_at, served_on, served_as
  )
  select v_day_id, m.meal_type, m.label, m.time_window, m.position,
         m.calories, m.protein_g, m.carbs_g, m.fat_g, m.fiber_g, m.items,
         (o ->> 'eaten_at')::timestamptz, (o ->> 'served_on')::date, o ->> 'served_as'
  from (
    select x.*, row_number() over (partition by x.meal_type order by x.position) as nth
    from jsonb_to_recordset(p_meals) as x(
      meal_type text, label text, time_window text, position int,
      calories int, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric,
      items jsonb
    )
  ) m
  left join lateral (
    select o from jsonb_array_elements(v_old) o
    where o ->> 'meal_type' = m.meal_type and (o ->> 'nth')::int = m.nth
  ) old on true;

  return v_day_id;
end;
$$;
