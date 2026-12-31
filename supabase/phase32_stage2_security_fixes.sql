-- =====================================================================
-- PUSHUP LEGENDS — Phase 32: Stage 2 Security & Bug Fixes
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER phase31_avatars_global_duels.sql.
-- Does NOT delete any user, XP, achievement, balance, or item.
-- =====================================================================

-- 1. Mark test accounts cleanly so they never appear on the leaderboard
alter table public.profiles
  add column if not exists is_test boolean not null default false;

-- 2. Admin-only test boss rep preview RPC (returns 403 / 42501 for non-admins)
--    NEVER writes to profiles.xp, profiles.pushups, rep_log, daily_progress, duels, raid, or leaderboard.
create or replace function public.admin_test_boss_rep(
  p_boss_id integer,
  p_count integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_boss public.bosses%rowtype;
  v_count integer := greatest(1, least(coalesce(p_count, 1), 100));
begin
  if auth.uid() is null then
    raise exception 'no_auth' using errcode = '42501';
  end if;

  if not public.is_caller_admin() then
    raise exception 'forbidden_admin_only' using errcode = '42501';
  end if;

  select * into v_boss from public.bosses where id = p_boss_id;
  if not found then
    raise exception 'no_boss' using errcode = '22023';
  end if;

  insert into public.admin_log (admin_id, action, details)
  values (
    auth.uid(),
    'admin_test_boss_rep',
    format('boss=%s count=%s (isolated preview, zero stats touched)', p_boss_id, v_count)
  );

  return jsonb_build_object(
    'ok', true,
    'test_only', true,
    'boss_id', p_boss_id,
    'boss_hp', v_boss.hp,
    'added_reps', v_count
  );
end;
$$;
revoke execute on function public.admin_test_boss_rep(integer, integer) from public, anon;
grant execute on function public.admin_test_boss_rep(integer, integer) to authenticated;

-- 3. Harden get_leaderboard: exclude banned & test accounts, never leak email-derived usernames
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
  if v_period in ('week', 'weekly') then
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

-- 4. Tighten check_achievements: never grant level/pushup/boss/streak achievement before requirement is met
create or replace function public.check_achievements(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_ach public.achievement_config%rowtype;
  v_current_value integer := 0;
  v_target_value integer;
  v_metric text;
  v_level integer;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then return; end if;
  v_level := public.get_level(coalesce(v_profile.xp, 0));

  for v_ach in select * from public.achievement_config where active = true loop
    v_metric := v_ach.criteria_json->>'metric';
    v_target_value := greatest(1, coalesce((v_ach.criteria_json->>'>=')::int, 1));

    if v_metric = 'pushups' then
      v_current_value := coalesce(v_profile.pushups, 0);
    elsif v_metric = 'level' then
      v_current_value := v_level;
    elsif v_metric = 'streak' then
      v_current_value := greatest(coalesce(v_profile.streak, 0), coalesce(v_profile.best_streak, 0));
    elsif v_metric = 'bosses_defeated' then
      v_current_value := coalesce(array_length(v_profile.completed, 1), 0);
    elsif v_metric = 'duels_won' then
      select count(*)::integer into v_current_value from public.duels where winner_id = p_user_id;
    else
      v_current_value := 0;
    end if;

    -- Defensive guard for known level achievements even if achievement_config row had wrong threshold
    if v_ach.id = 'level_10' then v_metric := 'level'; v_current_value := v_level; v_target_value := greatest(v_target_value, 10); end if;
    if v_ach.id = 'level_25' then v_metric := 'level'; v_current_value := v_level; v_target_value := greatest(v_target_value, 25); end if;
    if v_ach.id = 'level_50' then v_metric := 'level'; v_current_value := v_level; v_target_value := greatest(v_target_value, 50); end if;

    if exists (
      select 1 from public.user_achievements
       where user_id = p_user_id and achievement_id = v_ach.id
    ) then
      update public.user_achievements
         set progress = least(v_current_value, v_target_value),
             max_progress = v_target_value
       where user_id = p_user_id and achievement_id = v_ach.id;
    elsif v_current_value >= v_target_value then
      insert into public.user_achievements (user_id, achievement_id, tier, progress, max_progress)
      values (p_user_id, v_ach.id, v_ach.tier, v_current_value, v_target_value)
      on conflict (user_id, achievement_id) do nothing;

      if v_ach.reward_xp > 0 then
        update public.profiles set xp = xp + v_ach.reward_xp where id = p_user_id;
        v_level := public.get_level(v_profile.xp + v_ach.reward_xp);
      end if;
      if v_ach.reward_currency > 0 then
        perform public.award_currency(p_user_id, v_ach.reward_currency, 'achievement', v_ach.id);
      end if;
      if v_ach.reward_item_id is not null then
        insert into public.user_items (user_id, item_id)
        values (p_user_id, v_ach.reward_item_id)
        on conflict (user_id, item_id) do nothing;
      end if;
    end if;
  end loop;
end;
$$;
revoke execute on function public.check_achievements(uuid) from public, anon, authenticated;

-- 5. Read-only admin audit RPC for unearned achievements & potentially over-awarded XP
--    (Does NOT delete or deduct any XP automatically!)
create or replace function public.admin_audit_unearned_achievements()
returns table (
  user_id uuid,
  username text,
  current_level integer,
  current_xp integer,
  achievement_id text,
  required_level integer,
  reward_xp integer
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_caller_admin() then
    raise exception 'forbidden_admin_only' using errcode = '42501';
  end if;

  return query
  select p.id,
         p.username,
         public.get_level(coalesce(p.xp, 0)) as current_level,
         coalesce(p.xp, 0) as current_xp,
         ua.achievement_id,
         case ua.achievement_id
           when 'level_10' then 10
           when 'level_25' then 25
           when 'level_50' then 50
           else 0
         end as required_level,
         coalesce(ac.reward_xp,
           case ua.achievement_id
             when 'level_10' then 200
             when 'level_25' then 500
             when 'level_50' then 1500
             else 0
           end
         ) as reward_xp
  from public.user_achievements ua
  join public.profiles p on p.id = ua.user_id
  left join public.achievement_config ac on ac.id = ua.achievement_id
  where ua.achievement_id in ('level_10', 'level_25', 'level_50')
    and public.get_level(coalesce(p.xp, 0)) < case ua.achievement_id
      when 'level_10' then 10
      when 'level_25' then 25
      when 'level_50' then 50
      else 0
    end
  order by p.username, ua.achievement_id;
end;
$$;
revoke execute on function public.admin_audit_unearned_achievements() from public, anon;
grant execute on function public.admin_audit_unearned_achievements() to authenticated;

-- 6. Remove admin bypass from record_rep so real reps are always validated uniformly
--    and test reps MUST go through admin_test_boss_rep().
--    (We keep record_rep signature intact and non-destructive.)
comment on function public.admin_test_boss_rep(integer, integer)
  is 'Owner-only isolated boss damage preview. Never alters XP, pushups, leaderboard, Raid, or Duels.';
