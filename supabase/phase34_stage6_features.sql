-- Pushup Legends — Stage 6 Feature Migration
-- 1) Global Sale / Discount Config (Admin Panel -> e.g. 50% New Year Sale)
-- 2) Admin Delete User RPC (strict verified owner check)
-- 3) Monthly ('month') leaderboard period support
-- 4) Profiles Central Asia country & city columns
-- 5) Clans system (min 2 active, max 10 members, name + gallery avatar)

-- ============================================================
-- 1. GLOBAL SALE CONFIG
-- ============================================================
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.app_settings enable row level security;

drop policy if exists "app_settings_public_read" on public.app_settings;
create policy "app_settings_public_read"
  on public.app_settings for select
  using (key in ('global_sale'));

insert into public.app_settings (key, value)
values (
  'global_sale',
  jsonb_build_object(
    'enabled', false,
    'title', 'Yangi Yil aksiyasi',
    'percent', 50,
    'endsAt', null,
    'applyToSkins', true,
    'applyToDrops', true,
    'applyToProducts', true
  )
)
on conflict (key) do nothing;

create or replace function public.get_global_sale()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select value || jsonb_build_object('updatedAt', updated_at) from public.app_settings where key = 'global_sale'),
    jsonb_build_object(
      'enabled', false,
      'title', 'Yangi Yil aksiyasi',
      'percent', 0,
      'endsAt', null,
      'applyToSkins', true,
      'applyToDrops', true,
      'applyToProducts', true
    )
  );
$$;

create or replace function public.admin_set_global_sale(
  p_enabled boolean,
  p_title text,
  p_percent integer,
  p_ends_at timestamptz default null,
  p_apply_skins boolean default true,
  p_apply_drops boolean default true,
  p_apply_products boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_pct integer;
  v_val jsonb;
begin
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from 'javoxirt524@gmail.com' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  v_pct := least(90, greatest(0, coalesce(p_percent, 0)));
  v_val := jsonb_build_object(
    'enabled', coalesce(p_enabled, false),
    'title', left(coalesce(nullif(trim(p_title), ''), 'Aksiya'), 64),
    'percent', v_pct,
    'endsAt', p_ends_at,
    'applyToSkins', coalesce(p_apply_skins, true),
    'applyToDrops', coalesce(p_apply_drops, true),
    'applyToProducts', coalesce(p_apply_products, true)
  );

  insert into public.app_settings (key, value, updated_at, updated_by)
  values ('global_sale', v_val, now(), auth.uid())
  on conflict (key) do update
    set value = excluded.value,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by;

  return v_val || jsonb_build_object('updatedAt', now());
end;
$$;

-- ============================================================
-- 2. ADMIN DELETE USER (strict owner check, blocks self delete)
-- ============================================================
drop function if exists public.admin_delete_user(uuid);
create or replace function public.admin_delete_user(p_target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_email text;
begin
  select lower(email) into v_email from auth.users where id = auth.uid();
  if v_email is distinct from 'javoxirt524@gmail.com' then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_target_user_id = auth.uid() then
    raise exception 'cannot_delete_self';
  end if;

  begin
    insert into public.admin_log (admin_id, action, target_user_id, details)
    values (auth.uid(), 'delete_user', p_target_user_id, 'Deleted user account');
  exception when undefined_table then
    null;
  end;

  if to_regclass('public.clan_members') is not null then
    delete from public.clan_members where user_id = p_target_user_id;
  end if;
  delete from public.profiles where id = p_target_user_id;
  delete from auth.users where id = p_target_user_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  return jsonb_build_object('ok', true, 'deleted_user_id', p_target_user_id);
end;
$$;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- ============================================================
-- 3. PROFILES CENTRAL ASIA LOCATION
-- ============================================================
alter table public.profiles add column if not exists country text;
alter table public.profiles add column if not exists city text;
alter table public.profiles add column if not exists is_test boolean not null default false;
alter table public.profiles add column if not exists banned boolean not null default false;

-- ============================================================
-- 4. MONTHLY LEADERBOARD PERIOD ('month')
-- ============================================================
drop function if exists public.get_leaderboard(text, integer);
drop function if exists public.get_leaderboard(text);

create or replace function public.get_leaderboard(p_period text default 'all')
returns table (
  user_id uuid,
  username text,
  full_name text,
  xp bigint,
  pushups bigint,
  level integer,
  completed_count integer,
  avatar_id text
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_period text := lower(coalesce(p_period, 'all'));
  v_since timestamptz;
begin
  if v_period in ('month', 'monthly') then
    v_since := date_trunc('month', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             case
               when position('@' in coalesce(p.username, '')) > 0
                 or (u.email is not null and lower(coalesce(p.username, '')) = lower(split_part(u.email, '@', 1)))
               then 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6)
               else coalesce(nullif(trim(p.username), ''), 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6))
             end as username,
             case
               when position('@' in coalesce(p.full_name, '')) > 0
               then 'Jangchi'
               else coalesce(nullif(trim(p.full_name), ''), 'Jangchi')
             end as full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      left join auth.users u on u.id = p.id
      join public.rep_log r
        on r.user_id = p.id
       and r.created_at >= v_since
       and coalesce(r.source, 'live') in ('live', 'offline')
      where p.banned = false
        and coalesce(p.is_test, false) = false
      group by p.id, p.username, p.full_name, p.completed, p.avatar_id, u.email
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  elsif v_period in ('week', 'weekly') then
    v_since := date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             case
               when position('@' in coalesce(p.username, '')) > 0
                 or (u.email is not null and lower(coalesce(p.username, '')) = lower(split_part(u.email, '@', 1)))
               then 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6)
               else coalesce(nullif(trim(p.username), ''), 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6))
             end as username,
             case
               when position('@' in coalesce(p.full_name, '')) > 0
               then 'Jangchi'
               else coalesce(nullif(trim(p.full_name), ''), 'Jangchi')
             end as full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      left join auth.users u on u.id = p.id
      join public.rep_log r
        on r.user_id = p.id
       and r.created_at >= v_since
       and coalesce(r.source, 'live') in ('live', 'offline')
      where p.banned = false
        and coalesce(p.is_test, false) = false
      group by p.id, p.username, p.full_name, p.completed, p.avatar_id, u.email
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  elsif v_period in ('day', 'daily', 'today') then
    v_since := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             case
               when position('@' in coalesce(p.username, '')) > 0
                 or (u.email is not null and lower(coalesce(p.username, '')) = lower(split_part(u.email, '@', 1)))
               then 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6)
               else coalesce(nullif(trim(p.username), ''), 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6))
             end as username,
             case
               when position('@' in coalesce(p.full_name, '')) > 0
               then 'Jangchi'
               else coalesce(nullif(trim(p.full_name), ''), 'Jangchi')
             end as full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      left join auth.users u on u.id = p.id
      join public.rep_log r
        on r.user_id = p.id
       and r.created_at >= v_since
       and coalesce(r.source, 'live') in ('live', 'offline')
      where p.banned = false
        and coalesce(p.is_test, false) = false
      group by p.id, p.username, p.full_name, p.completed, p.avatar_id, u.email
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  else
    return query
      select p.id as user_id,
             case
               when position('@' in coalesce(p.username, '')) > 0
                 or (u.email is not null and lower(coalesce(p.username, '')) = lower(split_part(u.email, '@', 1)))
               then 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6)
               else coalesce(nullif(trim(p.username), ''), 'jangchi_' || substring(replace(p.id::text, '-', ''), 1, 6))
             end as username,
             case
               when position('@' in coalesce(p.full_name, '')) > 0
               then 'Jangchi'
               else coalesce(nullif(trim(p.full_name), ''), 'Jangchi')
             end as full_name,
             p.xp::bigint as xp,
             p.pushups::bigint as pushups,
             public.get_level(p.xp) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      left join auth.users u on u.id = p.id
      where p.banned = false
        and coalesce(p.is_test, false) = false
      order by p.xp desc, p.pushups desc
      limit 50;
  end if;
end;
$$;
revoke execute on function public.get_leaderboard(text) from public, anon;
grant execute on function public.get_leaderboard(text) to authenticated;

-- ============================================================
-- 5. CLANS SYSTEM (min 2 active, max 10 members)
-- ============================================================
create table if not exists public.clans (
  id text primary key,
  code text unique not null,
  name text not null check (char_length(trim(name)) between 3 and 32),
  description text not null default '' check (char_length(description) <= 140),
  avatar_data_url text,
  leader_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.clan_members (
  clan_id text not null references public.clans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('leader', 'member')) default 'member',
  joined_at timestamptz not null default now(),
  primary key (clan_id, user_id),
  unique (user_id)
);

alter table public.clans enable row level security;
alter table public.clan_members enable row level security;

drop policy if exists "clans_read_all" on public.clans;
create policy "clans_read_all" on public.clans for select using (true);

drop policy if exists "clan_members_read_all" on public.clan_members;
create policy "clan_members_read_all" on public.clan_members for select using (true);

create or replace function public.join_clan(p_clan_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.clan_members where user_id = auth.uid()) then
    raise exception 'already_in_clan';
  end if;

  select count(*) into v_count from public.clan_members where clan_id = p_clan_id;
  if v_count >= 10 then
    raise exception 'clan_full';
  end if;

  insert into public.clan_members (clan_id, user_id, role)
  values (p_clan_id, auth.uid(), 'member');

  return jsonb_build_object('ok', true, 'clan_id', p_clan_id, 'member_count', v_count + 1);
end;
$$;
