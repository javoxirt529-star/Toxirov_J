-- Phase 35: Viral Features (Clan Wars & Central Asia City/Country Wars RPCs)
-- Safe additive migration: preserves all existing profiles, XP, balances, and clans.

-- Ensure required columns exist even if an earlier migration wasn't applied yet
alter table public.profiles add column if not exists is_test boolean not null default false;
alter table public.profiles add column if not exists banned boolean not null default false;
alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists city text;

-- 1) Weekly Clan Wars Leaderboard (aggregates real push-ups & XP of clan members)
drop function if exists public.get_clan_wars_leaderboard();
create or replace function public.get_clan_wars_leaderboard()
returns table (
  clan_id text,
  name text,
  avatar_url text,
  members_count bigint,
  weekly_pushups bigint,
  total_xp bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id as clan_id,
    c.name,
    c.avatar_data_url as avatar_url,
    count(cm.user_id) as members_count,
    coalesce(sum(p.pushups), 0)::bigint as weekly_pushups,
    coalesce(sum(p.xp), 0)::bigint as total_xp
  from public.clans c
  left join public.clan_members cm on cm.clan_id = c.id
  left join public.profiles p on p.id = cm.user_id and coalesce(p.is_test, false) = false and coalesce(p.banned, false) = false
  group by c.id, c.name, c.avatar_data_url
  having count(cm.user_id) >= 1
  order by weekly_pushups desc, total_xp desc
  limit 50;
$$;

grant execute on function public.get_clan_wars_leaderboard() to anon, authenticated;

-- 2) Central Asia City & Country War Leaderboard
drop function if exists public.get_region_wars_leaderboard(text);
create or replace function public.get_region_wars_leaderboard(p_mode text default 'city')
returns table (
  country_code text,
  city text,
  players_count bigint,
  total_pushups bigint,
  total_xp bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce(nullif(upper(trim(p.country)), ''), 'UZ') as country_code,
    case when p_mode = 'country' then null else coalesce(nullif(trim(p.city), ''), 'Toshkent') end as city,
    count(*)::bigint as players_count,
    coalesce(sum(p.pushups), 0)::bigint as total_pushups,
    coalesce(sum(p.xp), 0)::bigint as total_xp
  from public.profiles p
  where coalesce(p.is_test, false) = false
    and coalesce(p.banned, false) = false
    and p.country is not null
  group by 1, 2
  order by total_pushups desc, total_xp desc
  limit 60;
$$;

grant execute on function public.get_region_wars_leaderboard(text) to anon, authenticated;
