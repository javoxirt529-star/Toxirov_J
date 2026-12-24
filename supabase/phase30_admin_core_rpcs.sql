-- =====================================================================
-- PUSHUP LEGENDS — Phase 30: Missing Core Admin Panel RPCs
-- Creates/updates all owner-locked admin RPCs called by src/lib/admin.ts
-- and reloads PostgREST schema cache.
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor.
-- =====================================================================

-- 1. Ensure admin_log is readable only by verified owner
alter table public.admin_log enable row level security;
drop policy if exists "admin_log_select_owner" on public.admin_log;
create policy "admin_log_select_owner" on public.admin_log
  for select to authenticated using (public.is_caller_admin());
grant select on public.admin_log to authenticated;

-- 2. Admin Dashboard stats
create or replace function public.admin_dashboard()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_total_users integer := 0;
  v_active_today integer := 0;
  v_total_reps bigint := 0;
  v_flagged jsonb := '[]'::jsonb;
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;

  select
    count(*)::integer,
    count(*) filter (where last_active_date = current_date)::integer,
    coalesce(sum(pushups), 0)::bigint
  into v_total_users, v_active_today, v_total_reps
  from public.profiles;

  select coalesce(jsonb_agg(to_jsonb(f)), '[]'::jsonb)
  into v_flagged
  from (
    select id, username, full_name, xp, pushups, banned, is_admin, anomaly_flags
      from public.profiles
     where coalesce(anomaly_flags, 0) > 0
     order by anomaly_flags desc, xp desc
     limit 20
  ) f;

  return jsonb_build_object(
    'total_users', v_total_users,
    'active_today', v_active_today,
    'total_reps', v_total_reps,
    'flagged', v_flagged
  );
end;
$$;
revoke execute on function public.admin_dashboard() from public, anon;
grant execute on function public.admin_dashboard() to authenticated;

-- 3. Admin Users list (search + pagination)
create or replace function public.admin_list_users(
  p_q text default '',
  p_page integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_q text := lower(trim(coalesce(p_q, '')));
  v_page integer := greatest(0, coalesce(p_page, 0));
  v_limit integer := 25;
  v_offset integer := v_page * v_limit;
  v_total integer := 0;
  v_users jsonb := '[]'::jsonb;
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;

  select count(*)::integer
  into v_total
  from public.profiles
  where v_q = ''
     or lower(coalesce(username, '')) like '%' || v_q || '%'
     or lower(coalesce(full_name, '')) like '%' || v_q || '%';

  select coalesce(jsonb_agg(to_jsonb(u)), '[]'::jsonb)
  into v_users
  from (
    select id, username, full_name, xp, pushups, banned, is_admin, coalesce(anomaly_flags, 0) as anomaly_flags
      from public.profiles
     where v_q = ''
        or lower(coalesce(username, '')) like '%' || v_q || '%'
        or lower(coalesce(full_name, '')) like '%' || v_q || '%'
     order by created_at desc nulls last, xp desc
     limit v_limit
    offset v_offset
  ) u;

  return jsonb_build_object(
    'users', v_users,
    'total', v_total
  );
end;
$$;
revoke execute on function public.admin_list_users(text, integer) from public, anon;
grant execute on function public.admin_list_users(text, integer) to authenticated;

-- 4. Admin Update User
create or replace function public.admin_update_user(
  p_id uuid,
  p_xp integer,
  p_pushups integer,
  p_full_name text,
  p_username text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_name text := left(trim(coalesce(p_full_name, '')), 80);
  v_user text := lower(trim(coalesce(p_username, '')));
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  if v_name = '' or v_user !~ '^[a-z0-9_]{3,16}$' then
    raise exception 'invalid_profile_data';
  end if;

  update public.profiles
     set xp = greatest(0, coalesce(p_xp, 0)),
         pushups = greatest(0, coalesce(p_pushups, 0)),
         full_name = v_name,
         username = v_user
   where id = p_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), 'update_user', p_id, format('xp=%s pushups=%s user=%s', greatest(0, coalesce(p_xp, 0)), greatest(0, coalesce(p_pushups, 0)), v_user));

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;
revoke execute on function public.admin_update_user(uuid, integer, integer, text, text) from public, anon;
grant execute on function public.admin_update_user(uuid, integer, integer, text, text) to authenticated;

-- 5. Admin Ban / Unban User
create or replace function public.admin_ban(
  p_id uuid,
  p_banned boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  if p_id = auth.uid() and coalesce(p_banned, false) then
    raise exception 'cannot_ban_self';
  end if;

  update public.profiles
     set banned = coalesce(p_banned, false)
   where id = p_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), case when coalesce(p_banned, false) then 'ban_user' else 'unban_user' end, p_id, format('banned=%s', coalesce(p_banned, false)));

  return jsonb_build_object('ok', true, 'id', p_id, 'banned', coalesce(p_banned, false));
end;
$$;
revoke execute on function public.admin_ban(uuid, boolean) from public, anon;
grant execute on function public.admin_ban(uuid, boolean) to authenticated;

-- 6. Admin Reset Progress
create or replace function public.admin_reset_progress(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;

  update public.profiles
     set xp = 0,
         pushups = 0,
         completed = '{}'::integer[],
         streak = 0
   where id = p_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), 'reset_progress', p_id, 'Progress reset to 0');

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;
revoke execute on function public.admin_reset_progress(uuid) from public, anon;
grant execute on function public.admin_reset_progress(uuid) to authenticated;

-- 7. Admin Delete User
create or replace function public.admin_delete_user(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  if p_id = auth.uid() then
    raise exception 'cannot_delete_self';
  end if;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), 'delete_user', p_id, 'Deleted user account');

  delete from auth.users where id = p_id;
  if not found then
    raise exception 'user_not_found';
  end if;

  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;
revoke execute on function public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_delete_user(uuid) to authenticated;

-- 8. Admin Grant / Revoke Skin Item
create or replace function public.admin_grant_item(
  p_user_id uuid,
  p_item_id integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  if not exists (select 1 from public.shop_items where id = p_item_id) then
    raise exception 'item_not_found';
  end if;

  insert into public.user_items (user_id, item_id)
  values (p_user_id, p_item_id)
  on conflict (user_id, item_id) do nothing;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), 'grant_item', p_user_id, format('item_id=%s', p_item_id));

  return jsonb_build_object('ok', true, 'user_id', p_user_id, 'item_id', p_item_id);
end;
$$;
revoke execute on function public.admin_grant_item(uuid, integer) from public, anon;
grant execute on function public.admin_grant_item(uuid, integer) to authenticated;

create or replace function public.admin_revoke_item(
  p_user_id uuid,
  p_item_id integer
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;

  delete from public.user_items
   where user_id = p_user_id
     and item_id = p_item_id;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (auth.uid(), 'revoke_item', p_user_id, format('item_id=%s', p_item_id));

  return jsonb_build_object('ok', true, 'user_id', p_user_id, 'item_id', p_item_id);
end;
$$;
revoke execute on function public.admin_revoke_item(uuid, integer) from public, anon;
grant execute on function public.admin_revoke_item(uuid, integer) to authenticated;

-- 9. Admin Upsert Skin Item
create or replace function public.admin_upsert_item(
  p_id integer,
  p_name text,
  p_kind text,
  p_description text,
  p_rarity text,
  p_price integer,
  p_config jsonb,
  p_active boolean
)
returns integer
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_id integer := coalesce(p_id, 0);
  v_name text := upper(trim(coalesce(p_name, '')));
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  if v_name = '' then
    raise exception 'invalid_name';
  end if;

  if v_id <= 0 then
    select coalesce(max(id), 0) + 1 into v_id from public.shop_items;
  end if;

  insert into public.shop_items (id, name, kind, description, rarity, price, config, active)
  values (
    v_id,
    left(v_name, 80),
    coalesce(nullif(trim(p_kind), ''), 'skeleton_skin'),
    left(coalesce(p_description, ''), 300),
    coalesce(nullif(trim(p_rarity), ''), 'Oddiy'),
    greatest(0, coalesce(p_price, 0)),
    coalesce(p_config, '{}'::jsonb),
    coalesce(p_active, true)
  )
  on conflict (id) do update
    set name = excluded.name,
        kind = excluded.kind,
        description = excluded.description,
        rarity = excluded.rarity,
        price = excluded.price,
        config = excluded.config,
        active = excluded.active;

  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'upsert_item', format('#%s %s price=%s active=%s', v_id, v_name, greatest(0, coalesce(p_price, 0)), coalesce(p_active, true)));

  return v_id;
end;
$$;
revoke execute on function public.admin_upsert_item(integer, text, text, text, text, integer, jsonb, boolean) from public, anon;
grant execute on function public.admin_upsert_item(integer, text, text, text, text, integer, jsonb, boolean) to authenticated;

-- 10. Force PostgREST schema cache reload immediately
notify pgrst, 'reload schema';
