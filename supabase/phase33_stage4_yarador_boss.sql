-- Pushup Legends: Phase 33 — "YARADOR BOSS" Core Loop (Non-Destructive & Idempotent)
-- Adds server persistence tables for Wounded Boss revenge state, Boss Stars (1-3),
-- Shadow Timelines, and Weekly Raid contributions (strictly excluding admin test reps).

create table if not exists public.wounded_bosses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  boss_id integer not null,
  remaining_hp integer not null check (remaining_hp >= 0),
  original_hp integer not null check (original_hp > 0),
  wounded_at timestamptz not null default now(),
  expires_at timestamptz not null,
  rest_ends_at timestamptz not null,
  last_defeat_xp integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.wounded_bosses enable row level security;

drop policy if exists "wounded_bosses_owner_select" on public.wounded_bosses;
create policy "wounded_bosses_owner_select" on public.wounded_bosses
  for select using (auth.uid() = user_id);

drop policy if exists "wounded_bosses_owner_upsert" on public.wounded_bosses;
create policy "wounded_bosses_owner_upsert" on public.wounded_bosses
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.boss_stars (
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id integer not null,
  stars smallint not null check (stars between 1 and 3),
  perfect_ratio numeric(5,2) not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, boss_id)
);

alter table public.boss_stars enable row level security;

drop policy if exists "boss_stars_owner_select" on public.boss_stars;
create policy "boss_stars_owner_select" on public.boss_stars
  for select using (auth.uid() = user_id);

drop policy if exists "boss_stars_owner_upsert" on public.boss_stars;
create policy "boss_stars_owner_upsert" on public.boss_stars
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.boss_shadow_timelines (
  user_id uuid not null references public.profiles(id) on delete cascade,
  boss_id integer not null,
  elapsed_ms integer[] not null default '{}',
  best_time_ms integer not null check (best_time_ms > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, boss_id)
);

alter table public.boss_shadow_timelines enable row level security;

drop policy if exists "shadow_timelines_owner_all" on public.boss_shadow_timelines;
create policy "shadow_timelines_owner_all" on public.boss_shadow_timelines
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.weekly_raid_state (
  week_key text primary key,
  boss_id integer not null,
  target_hp integer not null default 10000,
  total_damage integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.weekly_raid_state enable row level security;

drop policy if exists "weekly_raid_public_read" on public.weekly_raid_state;
create policy "weekly_raid_public_read" on public.weekly_raid_state
  for select using (true);

create table if not exists public.weekly_raid_contributions (
  week_key text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  day_key date not null default current_date,
  damage integer not null default 0 check (damage between 0 and 250),
  updated_at timestamptz not null default now(),
  primary key (week_key, user_id, day_key)
);

alter table public.weekly_raid_contributions enable row level security;

drop policy if exists "raid_contrib_owner_select" on public.weekly_raid_contributions;
create policy "raid_contrib_owner_select" on public.weekly_raid_contributions
  for select using (auth.uid() = user_id);

create or replace function public.contribute_weekly_raid(
  p_week_key text,
  p_boss_id integer,
  p_damage integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := current_date;
  v_cur integer := 0;
  v_accept integer := 0;
  v_total integer := 0;
  v_target integer := 10000;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;
  if p_damage is null or p_damage <= 0 or p_damage > 10 then
    raise exception 'invalid_damage' using errcode = '22023';
  end if;

  insert into public.weekly_raid_state (week_key, boss_id, target_hp, total_damage)
  values (p_week_key, p_boss_id, 10000, 0)
  on conflict (week_key) do nothing;

  select coalesce(damage, 0) into v_cur
  from public.weekly_raid_contributions
  where week_key = p_week_key and user_id = v_uid and day_key = v_today;

  v_accept := least(greatest(0, 250 - v_cur), p_damage);

  if v_accept > 0 then
    insert into public.weekly_raid_contributions (week_key, user_id, day_key, damage, updated_at)
    values (p_week_key, v_uid, v_today, v_accept, now())
    on conflict (week_key, user_id, day_key)
    do update set damage = weekly_raid_contributions.damage + excluded.damage, updated_at = now();

    update public.weekly_raid_state
    set total_damage = least(target_hp, total_damage + v_accept), updated_at = now()
    where week_key = p_week_key
    returning total_damage, target_hp into v_total, v_target;
  else
    select total_damage, target_hp into v_total, v_target
    from public.weekly_raid_state
    where week_key = p_week_key;
  end if;

  return jsonb_build_object(
    'accepted', v_accept,
    'daily_damage', v_cur + v_accept,
    'daily_cap', 250,
    'total_damage', v_total,
    'target_hp', v_target
  );
end;
$$;

grant execute on function public.contribute_weekly_raid(text, integer, integer) to authenticated;
