-- =====================================================================
-- PUSHUP LEGENDS — Phase 31: Anime Avatars & Global Online Duel Matchmaking
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER phase30_admin_core_rpcs.sql.
-- Zero existing users, balances, duels, or items are modified or deleted.
-- =====================================================================

-- 1. Add avatar_id to public.profiles (starter default: 'cinder')
alter table public.profiles
  add column if not exists avatar_id text not null default 'cinder';

-- 2. RPC: set_avatar(p_avatar_id) — validates ID & updates caller's own profile
create or replace function public.set_avatar(p_avatar_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_clean text := lower(trim(coalesce(p_avatar_id, '')));
  v_allowed text[] := array[
    'cinder','spark','zephyr','toxin',
    'sol','glacier','drift','rift',
    'phoenix','kitsune','emperor','reaper',
    'valkyrie','overlord','phantom','titan'
  ];
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if not (v_clean = any(v_allowed)) then
    raise exception 'invalid_avatar';
  end if;

  update public.profiles
     set avatar_id = v_clean
   where id = v_id;

  return jsonb_build_object('ok', true, 'avatar_id', v_clean);
end;
$$;
revoke execute on function public.set_avatar(text) from public, anon;
grant execute on function public.set_avatar(text) to authenticated;

-- 3. Update get_leaderboard to also return avatar_id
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
set search_path = public
as $$
declare
  v_period text := lower(coalesce(p_period, 'all'));
  v_since timestamptz;
begin
  if v_period in ('week', 'weekly') then
    v_since := date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      join public.rep_log r
        on r.user_id = p.id and r.created_at >= v_since
      where p.banned = false
      group by p.id, p.username, p.full_name, p.completed, p.avatar_id
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  elsif v_period in ('day', 'daily', 'today') then
    v_since := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      join public.rep_log r
        on r.user_id = p.id and r.created_at >= v_since
      where p.banned = false
      group by p.id, p.username, p.full_name, p.completed, p.avatar_id
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  else
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             p.xp::bigint as xp,
             p.pushups::bigint as pushups,
             public.get_level(p.xp) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count,
             coalesce(p.avatar_id, 'cinder') as avatar_id
      from public.profiles p
      where p.banned = false
      order by p.xp desc, p.pushups desc
      limit 50;
  end if;
end;
$$;
revoke execute on function public.get_leaderboard(text) from public, anon;
grant execute on function public.get_leaderboard(text) to authenticated;

-- 4. Add is_global flag to public.duels for Global Online Matchmaking
alter table public.duels
  add column if not exists is_global boolean not null default false;

create index if not exists idx_duels_global_waiting
  on public.duels (is_global, status, stake, target_reps, created_at desc)
  where is_global = true and status = 'waiting';

-- 5. Upgrade get_duel_snapshot_internal to include avatars, levels & is_global
create or replace function public.get_duel_snapshot_internal(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_host record;
  v_guest record;
  v_players jsonb;
begin
  select * into v_duel from public.duels where id = p_duel_id;
  if not found then raise exception 'no_duel'; end if;

  select dp.user_id, dp.reps, p.full_name, p.username, coalesce(p.avatar_id, 'cinder') as avatar_id, public.get_level(p.xp) as level
    into v_host
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id and dp.user_id = v_duel.created_by
   limit 1;

  select dp.user_id, dp.reps, p.full_name, p.username, coalesce(p.avatar_id, 'cinder') as avatar_id, public.get_level(p.xp) as level
    into v_guest
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id and dp.user_id <> v_duel.created_by
   order by dp.reps desc
   limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', dp.user_id,
    'username', p.username,
    'full_name', p.full_name,
    'avatar_id', coalesce(p.avatar_id, 'cinder'),
    'level', public.get_level(p.xp),
    'reps', dp.reps,
    'finished_at', dp.finished_at
  ) order by dp.reps desc, dp.finished_at asc nulls last), '[]'::jsonb)
    into v_players
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id;

  return jsonb_build_object(
    'id', v_duel.id,
    'duel_id', v_duel.id,
    'code', v_duel.code,
    'status', v_duel.status,
    'is_global', coalesce(v_duel.is_global, false),
    'target_reps', v_duel.target_reps,
    'stake', coalesce(v_duel.stake, 0),
    'host_id', v_duel.created_by,
    'guest_id', v_guest.user_id,
    'host_reps', coalesce(v_host.reps, 0),
    'guest_reps', coalesce(v_guest.reps, 0),
    'host_name', coalesce(v_host.full_name, v_host.username, 'Jangchi'),
    'guest_name', case when v_guest.user_id is not null then coalesce(v_guest.full_name, v_guest.username) else null end,
    'host_avatar_id', coalesce(v_host.avatar_id, 'cinder'),
    'guest_avatar_id', case when v_guest.user_id is not null then coalesce(v_guest.avatar_id, 'cinder') else null end,
    'host_level', coalesce(v_host.level, 1),
    'guest_level', case when v_guest.user_id is not null then coalesce(v_guest.level, 1) else null end,
    'winner_id', v_duel.winner_id,
    'time_limit_seconds', v_duel.time_limit_seconds,
    'deadline', v_duel.deadline,
    'remaining', case
      when v_duel.status = 'live' and v_duel.deadline is not null
      then greatest(0, extract(epoch from (v_duel.deadline - clock_timestamp()))::integer)
      else null
    end,
    'players', v_players
  );
end;
$$;
revoke execute on function public.get_duel_snapshot_internal(uuid) from public, anon, authenticated;

-- 6. RPC: find_global_duel(p_target_reps, p_stake) — fair level-bracket online matchmaking
create or replace function public.find_global_duel(
  p_target_reps integer default 15,
  p_stake integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_my_xp integer := 0;
  v_my_level integer := 1;
  v_stake integer := greatest(0, least(1000, coalesce(p_stake, 0)));
  v_target integer := greatest(5, least(500, coalesce(p_target_reps, 15)));
  v_match_id uuid;
  v_code text;
  v_meta jsonb := '{}'::jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select coalesce(xp, 0) into v_my_xp from public.profiles where id = v_id;
  v_my_level := public.get_level(v_my_xp);

  -- Look for an open global waiting duel created by another player within ±12 levels
  select d.id into v_match_id
    from public.duels d
    join public.profiles hp on hp.id = d.created_by
   where d.is_global = true
     and d.status = 'waiting'
     and d.created_by <> v_id
     and coalesce(d.stake, 0) = v_stake
     and abs(public.get_level(hp.xp) - v_my_level) <= 12
     and (select count(*) from public.duel_players dp where dp.duel_id = d.id) = 1
   order by abs(d.target_reps - v_target) asc, d.created_at asc
   limit 1
   for update skip locked;

  if v_match_id is not null then
    if v_stake > 0 then
      v_meta := public.lock_duel_stake_internal(v_id, v_match_id, v_stake);
    end if;

    insert into public.duel_players (duel_id, user_id, stake_locked, stake_meta)
    values (v_match_id, v_id, v_stake, v_meta)
    on conflict do nothing;

    update public.duels
       set status = 'live',
           started_at = now()
     where id = v_match_id;

    return public.get_duel_snapshot_internal(v_match_id);
  end if;

  -- Otherwise create a new open global waiting duel
  loop
    v_code := 'G' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5));
    exit when not exists (
      select 1 from public.duels where code = v_code and status in ('waiting','countdown','live')
    );
  end loop;

  insert into public.duels (code, target_reps, stake, status, created_by, is_global)
  values (v_code, v_target, v_stake, 'waiting', v_id, true)
  returning id into v_match_id;

  if v_stake > 0 then
    v_meta := public.lock_duel_stake_internal(v_id, v_match_id, v_stake);
  end if;

  insert into public.duel_players (duel_id, user_id, stake_locked, stake_meta)
  values (v_match_id, v_id, v_stake, v_meta);

  return public.get_duel_snapshot_internal(v_match_id);
end;
$$;
revoke execute on function public.find_global_duel(integer, integer) from public, anon;
grant execute on function public.find_global_duel(integer, integer) to authenticated;

-- 7. Update final and mid-tier boss titles and lore to imperial/legendary themes
update public.bosses set name = 'MUZLIK QOTILI' where id = 11;
update public.bosses set name = 'CHAQMOQ SARKARDASI' where id = 47;
update public.bosses set lore = 'Abadiyat Hukmdoridan oldingi eng qudratli dev.' where id = 49;
update public.bosses set name = 'ABADIYAT HUKMDORI' where id = 50;
update public.bosses set name = 'PULSAR HUKMDORI' where id = 97;
update public.bosses set lore = 'Oliy Imperatorning so''nggi qo''riqchi ajdarhosi.' where id = 98;
update public.bosses set lore = 'Oliy Afsona darajasidan oldingi eng buyuk jang.' where id = 99;
update public.bosses set name = 'OLIY IMPERATOR' where id = 100;

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
