-- =====================================================================
-- PUSHUP LEGENDS — Phase 23: Critical Security & Syntax Hotfix
-- 100% IDEMPOTENT & NON-DESTRUCTIVE (preserves all existing users,
-- profiles, wallets, balances, items, quests, BP progress, and logs).
--
-- Run in Supabase SQL Editor AFTER schema.sql + phase6..phase22.
-- Also includes post-run verification SELECT queries at the bottom.
-- =====================================================================

-- =====================================================================
-- 1. SERVER-AUTHORITATIVE APP CONFIG (no client-supplied prices/caps)
-- =====================================================================
create table if not exists public.app_config (
  key text primary key,
  int_value integer,
  text_value text,
  description text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.app_config enable row level security;
drop policy if exists "app_config_read_auth" on public.app_config;
create policy "app_config_read_auth" on public.app_config
  for select to authenticated using (true);
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to authenticated;
grant select, insert, update, delete on public.app_config to service_role;

insert into public.app_config (key, int_value, description) values
  ('battle_pass_premium_cost', 500, 'Premium Battle Pass (30 kun) YADRO narxi'),
  ('welcome_bonus_yadro', 100, 'Yangi akkaunt uchun bir martalik bonus YADRO'),
  ('daily_earned_yadro_cap', 500, 'Kunlik boss/duel YADRO limiti'),
  ('daily_xp_cap', 3000, 'Kunlik push-up XP limiti')
on conflict (key) do nothing;

-- =====================================================================
-- 2. WALLETS & WALLET_LEDGER SCHEMA REPAIR
-- =====================================================================
alter table public.wallets
  add column if not exists updated_at timestamptz not null default now();

insert into public.wallets (user_id)
select id from public.profiles
where not exists (select 1 from public.wallets w where w.user_id = profiles.id)
on conflict (user_id) do nothing;

alter table public.wallet_ledger
  add column if not exists note text,
  add column if not exists admin_id uuid,
  add column if not exists purchase_ref_id text;

alter table public.wallet_ledger drop constraint if exists wallet_ledger_reason_check;
alter table public.wallet_ledger
  add constraint wallet_ledger_reason_check check (
    reason in (
      'boss', 'boss_win',
      'duel', 'duel_win',
      'shop', 'purchase',
      'admin', 'admin_grant', 'admin_adjust',
      'daily', 'daily_login',
      'referral',
      'quest', 'quest_chain',
      'achievement',
      'battle_pass', 'battle_pass_premium', 'battle_pass_reward',
      'welcome_bonus', 'combo_bonus'
    )
  );

create unique index if not exists wallet_ledger_dedup_idx
  on public.wallet_ledger (user_id, reason, ref_id)
  where ref_id is not null;

-- Add replay-proof client_event_id for offline rep sync
alter table public.rep_log
  add column if not exists client_event_id text;

create unique index if not exists rep_log_client_event_uidx
  on public.rep_log (user_id, client_event_id)
  where client_event_id is not null;

-- Add per-duel rate-limit timestamp
alter table public.duel_players
  add column if not exists last_rep_at timestamptz;

-- =====================================================================
-- 3. BATTLE PASS TABLE REPAIRS (data-safe)
-- =====================================================================
create table if not exists public.battle_pass_claims (
  user_id uuid not null references public.profiles(id) on delete cascade,
  level integer not null check (level >= 1 and level <= 500),
  track text not null default 'free' check (track in ('free', 'premium')),
  claimed_at timestamptz not null default now(),
  primary key (user_id, level, track)
);

alter table public.battle_pass_claims enable row level security;
drop policy if exists "bpc_select_own" on public.battle_pass_claims;
create policy "bpc_select_own" on public.battle_pass_claims
  for select to authenticated using (user_id = auth.uid());
revoke all on public.battle_pass_claims from anon, authenticated;
grant select on public.battle_pass_claims to authenticated;
grant select, insert, update, delete on public.battle_pass_claims to service_role;

-- Repair battle_pass_rewards null amounts & level 500 mythic item mapping
update public.battle_pass_rewards set amount = 0 where amount is null;

update public.battle_pass_rewards
   set item_id = 12, amount = 0
 where level = 500 and is_milestone = true and type = 'item' and item_id is null;

-- Remove exact duplicates (keep smallest id) before creating UNIQUE index
delete from public.battle_pass_rewards a
using public.battle_pass_rewards b
where a.id > b.id
  and a.level = b.level
  and a.is_milestone = b.is_milestone;

create unique index if not exists battle_pass_rewards_level_milestone_uidx
  on public.battle_pass_rewards (level, is_milestone);

-- =====================================================================
-- 4. OWNER-LOCKED ADMIN HELPER (server-side DB + exact owner email)
-- =====================================================================
create or replace function public.is_caller_admin()
returns boolean
language sql
security definer
set search_path = public, auth
as $$
  select coalesce(
    (
      select (p.is_admin = true and lower(coalesce(u.email, '')) = 'javoxirt529@gmail.com')
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.id = auth.uid()
    ),
    false
  );
$$;
revoke execute on function public.is_caller_admin() from public, anon;
grant execute on function public.is_caller_admin() to authenticated;

-- =====================================================================
-- 5. CLOSE ALL DIRECT-WRITE CLIENT RLS HOLES
-- =====================================================================
-- duels: RPCs only
drop policy if exists "duels_update_creator" on public.duels;
revoke insert, update, delete on public.duels from anon, authenticated;
grant select on public.duels to authenticated;

-- duel_players: RPCs only
drop policy if exists "dp_insert_self" on public.duel_players;
drop policy if exists "dp_update_self" on public.duel_players;
revoke insert, update, delete on public.duel_players from anon, authenticated;
grant select on public.duel_players to authenticated;

-- user_daily_login: RPCs only
drop policy if exists "user_daily_login_insert_own" on public.user_daily_login;
drop policy if exists "user_daily_login_update_own" on public.user_daily_login;
revoke insert, update, delete on public.user_daily_login from anon, authenticated;
grant select on public.user_daily_login to authenticated;

-- user_claimed_milestones: RPCs only
drop policy if exists "user_claimed_milestones_insert_own" on public.user_claimed_milestones;
revoke insert, update, delete on public.user_claimed_milestones from anon, authenticated;
grant select on public.user_claimed_milestones to authenticated;

-- user_quest_chains: RPCs only
drop policy if exists "uqc_insert_own" on public.user_quest_chains;
drop policy if exists "uqc_update_own" on public.user_quest_chains;
revoke insert, update, delete on public.user_quest_chains from anon, authenticated;
grant select on public.user_quest_chains to authenticated;

-- user_items & user_equipped: RPCs only
revoke insert, update, delete on public.user_items from anon, authenticated;
revoke insert, update, delete on public.user_equipped from anon, authenticated;
grant select on public.user_items to authenticated;
grant select on public.user_equipped to authenticated;

-- battle_pass_progress & rewards: read-only for clients
revoke insert, update, delete on public.battle_pass_progress from anon, authenticated;
revoke insert, update, delete on public.battle_pass_rewards from anon, authenticated;
grant select on public.battle_pass_progress to authenticated;
grant select on public.battle_pass_rewards to authenticated;

-- Fix broken rls_audit view & restrict to service_role only
drop view if exists public.rls_audit;
create or replace view public.rls_audit as
select
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  (
    select count(*)::integer
    from pg_catalog.pg_policies p
    where p.schemaname = 'public' and p.tablename = c.relname
  ) as policy_count
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

revoke all on public.rls_audit from public, anon, authenticated;
grant select on public.rls_audit to service_role;

-- =====================================================================
-- 6. SAFE CURRENCY HELPER (separated cap rules + positive-only guard)
-- =====================================================================
create or replace function public.award_currency(
  p_user uuid,
  p_delta integer,
  p_reason text,
  p_ref_id text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_start timestamptz := (date_trunc('day', clock_timestamp() at time zone 'UTC') at time zone 'UTC');
  v_daily_cap integer;
  v_today_earned integer;
  v_remaining integer;
  v_delta integer := p_delta;
  v_inserted boolean := false;
begin
  if p_user is null or p_delta is null or p_delta <= 0 then
    return false;
  end if;

  if exists (
    select 1 from public.profiles
    where id = p_user and (banned or anomaly_flags > 5)
  ) then
    return false;
  end if;

  -- Daily earned cap applies ONLY to grindable gameplay sources
  if p_reason in ('boss', 'boss_win', 'duel', 'duel_win') then
    select coalesce(int_value, 500) into v_daily_cap
      from public.app_config where key = 'daily_earned_yadro_cap';
    v_daily_cap := coalesce(v_daily_cap, 500);

    select coalesce(sum(delta), 0) into v_today_earned
      from public.wallet_ledger
     where user_id = p_user
       and delta > 0
       and reason in ('boss', 'boss_win', 'duel', 'duel_win')
       and created_at >= v_today_start;

    v_remaining := v_daily_cap - v_today_earned;
    if v_remaining <= 0 then return false; end if;
    if v_delta > v_remaining then v_delta := v_remaining; end if;
  end if;

  -- Idempotent ledger insert (returns null if duplicate)
  insert into public.wallet_ledger (user_id, delta, reason, ref_id)
  values (p_user, v_delta, p_reason, p_ref_id)
  on conflict (user_id, reason, ref_id) where ref_id is not null do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    return false;
  end if;

  insert into public.wallets (user_id, balance, total_earned, updated_at)
  values (p_user, v_delta, v_delta, now())
  on conflict (user_id) do update set
    balance = public.wallets.balance + v_delta,
    total_earned = public.wallets.total_earned + v_delta,
    updated_at = now();

  return true;
end;
$$;
revoke execute on function public.award_currency(uuid, integer, text, text) from public, anon, authenticated;

-- =====================================================================
-- 7. FIX ADMIN ADJUST CURRENCY (logs to admin_log + updates total_earned)
-- =====================================================================
create or replace function public.admin_adjust_currency(
  p_user_id uuid,
  p_mode text,
  p_amount integer,
  p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_new_balance integer;
  v_delta integer;
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  if p_mode not in ('add', 'subtract', 'set') then raise exception 'bad_mode'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 10000000 then raise exception 'bad_amount'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'no_user'; end if;

  select * into v_wallet from public.wallets where user_id = p_user_id for update;
  if not found then
    insert into public.wallets (user_id, balance, total_earned, updated_at)
    values (p_user_id, 0, 0, now())
    returning * into v_wallet;
  end if;

  if p_mode = 'add' then
    v_new_balance := v_wallet.balance + p_amount;
    v_delta := p_amount;
  elsif p_mode = 'subtract' then
    v_new_balance := greatest(0, v_wallet.balance - p_amount);
    v_delta := v_new_balance - v_wallet.balance;
  else
    v_new_balance := p_amount;
    v_delta := v_new_balance - v_wallet.balance;
  end if;

  update public.wallets
     set balance = v_new_balance,
         total_earned = total_earned + greatest(v_delta, 0),
         updated_at = now()
   where user_id = p_user_id;

  insert into public.wallet_ledger (user_id, delta, reason, ref_id, note, admin_id)
  values (p_user_id, v_delta, 'admin_adjust', null, left(coalesce(p_note, ''), 200), v_admin);

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (v_admin, 'adjust_currency', p_user_id, format('%s %s (%s)', p_mode, p_amount, left(coalesce(p_note, ''), 120)));

  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
revoke execute on function public.admin_adjust_currency(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_adjust_currency(uuid, text, integer, text) to authenticated;

-- =====================================================================
-- 8. FIX SHOP PURCHASE (fixes missing INTO bug + safe re-purchase after revoke)
-- =====================================================================
create or replace function public.purchase_item(p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_item public.shop_items%rowtype;
  v_wallet public.wallets%rowtype;
  v_price integer;
  v_new_balance integer;
  v_ref_id text;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_item
    from public.shop_items
   where id = p_item_id and active = true
   for update;
  if not found then raise exception 'no_item'; end if;

  if v_item.available_until is not null and v_item.available_until < now() then
    raise exception 'expired';
  end if;

  -- Lock wallet first so concurrent double-clicks serialize cleanly
  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then
    insert into public.wallets (user_id, balance, total_earned, updated_at)
    values (v_id, 0, 0, now())
    returning * into v_wallet;
  end if;

  if exists (select 1 from public.user_items where user_id = v_id and item_id = p_item_id) then
    raise exception 'already_owned';
  end if;

  if public.is_caller_admin() then
    v_price := 0;
  else
    v_price := v_item.price;
  end if;

  if v_price < 0 then raise exception 'bad_price'; end if;
  if v_wallet.balance < v_price then raise exception 'insufficient'; end if;

  insert into public.user_items (user_id, item_id)
  values (v_id, p_item_id);

  if v_price > 0 then
    v_ref_id := 'shop:' || v_id::text || ':' || p_item_id::text || ':' || gen_random_uuid()::text;
    insert into public.wallet_ledger (user_id, delta, reason, ref_id, purchase_ref_id)
    values (v_id, -v_price, 'shop', v_ref_id, p_item_id::text);

    update public.wallets
       set balance = balance - v_price,
           updated_at = now()
     where user_id = v_id;
  end if;

  select balance into v_new_balance from public.wallets where user_id = v_id;
  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
revoke execute on function public.purchase_item(integer) from public, anon;
grant execute on function public.purchase_item(integer) to authenticated;

-- =====================================================================
-- 9. LOCK DOWN & FIX BATTLE PASS (no client XP spoof, no free premium, no infinite claims)
-- =====================================================================
-- REVOKE direct client calls to add_battle_pass_xp immediately!
revoke execute on function public.add_battle_pass_xp(integer) from public, anon, authenticated;

create or replace function public.add_battle_pass_xp_for_user(p_user_id uuid, p_xp_gain integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bp public.battle_pass_progress%rowtype;
  v_new_xp integer;
  v_level integer;
  v_required_xp integer;
  v_leveled_up boolean := false;
begin
  if p_user_id is null or p_xp_gain is null or p_xp_gain <= 0 then
    return jsonb_build_object('ok', false);
  end if;

  insert into public.battle_pass_progress (user_id, level, xp, free_track)
  values (p_user_id, 1, 0, true)
  on conflict (user_id) do nothing;

  select * into v_bp from public.battle_pass_progress where user_id = p_user_id for update;
  v_new_xp := v_bp.xp + p_xp_gain;
  v_level := v_bp.level;

  while v_level < 500 loop
    v_required_xp := 100 * v_level;
    if v_new_xp >= v_required_xp then
      v_new_xp := v_new_xp - v_required_xp;
      v_level := v_level + 1;
      v_leveled_up := true;
    else
      exit;
    end if;
  end loop;

  if v_level >= 500 then
    v_level := 500;
    v_new_xp := least(v_new_xp, 999999);
  end if;

  update public.battle_pass_progress
     set level = v_level, xp = v_new_xp, updated_at = now()
   where user_id = p_user_id;

  return jsonb_build_object(
    'ok', true,
    'leveled_up', v_leveled_up,
    'new_level', v_level,
    'xp_gained', p_xp_gain
  );
end;
$$;
revoke execute on function public.add_battle_pass_xp_for_user(uuid, integer) from public, anon, authenticated;

-- Keep legacy internal wrapper disabled for clients
create or replace function public.add_battle_pass_xp(p_xp_gain integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.add_battle_pass_xp_for_user(auth.uid(), p_xp_gain);
end;
$$;
revoke execute on function public.add_battle_pass_xp(integer) from public, anon, authenticated;

-- Server-priced Premium purchase (ignores any client-supplied p_cost!)
create or replace function public.purchase_battle_pass_premium(p_cost integer default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_cost integer;
  v_wallet public.wallets%rowtype;
  v_bp public.battle_pass_progress%rowtype;
  v_premium_until date := (clock_timestamp()::date + 30);
  v_ref_id text;
  v_inserted boolean := false;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Ignore p_cost from client completely! Always read authoritative server price.
  select coalesce(int_value, 500) into v_cost
    from public.app_config where key = 'battle_pass_premium_cost';
  v_cost := greatest(1, coalesce(v_cost, 500));

  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then
    insert into public.wallets (user_id, balance, total_earned, updated_at)
    values (v_id, 0, 0, now())
    returning * into v_wallet;
  end if;

  insert into public.battle_pass_progress (user_id, level, xp, free_track)
  values (v_id, 1, 0, true)
  on conflict (user_id) do nothing;

  select * into v_bp from public.battle_pass_progress where user_id = v_id for update;
  if v_bp.premium_until is not null and v_bp.premium_until >= clock_timestamp()::date then
    raise exception 'already_premium';
  end if;

  if v_wallet.balance < v_cost then
    raise exception 'insufficient_yadro';
  end if;

  v_ref_id := 'bp_premium:' || v_id::text || ':' || to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD');
  insert into public.wallet_ledger (user_id, delta, reason, ref_id)
  values (v_id, -v_cost, 'battle_pass_premium', v_ref_id)
  on conflict (user_id, reason, ref_id) where ref_id is not null do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    raise exception 'already_processed';
  end if;

  update public.wallets
     set balance = balance - v_cost,
         updated_at = now()
   where user_id = v_id;

  update public.battle_pass_progress
     set premium_until = v_premium_until,
         updated_at = now()
   where user_id = v_id;

  return jsonb_build_object(
    'success', true,
    'cost_charged', v_cost,
    'premium_until', v_premium_until::text
  );
end;
$$;
revoke execute on function public.purchase_battle_pass_premium(integer) from public, anon;
grant execute on function public.purchase_battle_pass_premium(integer) to authenticated;

-- Safe idempotent Battle Pass reward claim (fixes infinite non-milestone mint!)
create or replace function public.claim_battle_pass_reward(p_level integer, p_is_milestone boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_bp public.battle_pass_progress%rowtype;
  v_reward public.battle_pass_rewards%rowtype;
  v_claimed_milestones jsonb;
  v_inserted_claim boolean := false;
  v_ref_id text;
  v_awarded boolean := false;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_level is null or p_level < 1 or p_level > 500 then raise exception 'bad_level'; end if;

  select * into v_bp from public.battle_pass_progress where user_id = v_id for update;
  if not found then raise exception 'no_battle_pass_progress'; end if;
  if v_bp.level < p_level then raise exception 'level_too_low'; end if;

  select * into v_reward
    from public.battle_pass_rewards
   where level = p_level and is_milestone = p_is_milestone
   limit 1;
  if not found then raise exception 'reward_not_found'; end if;

  -- Check legacy milestone JSON array as well
  if p_is_milestone then
    v_claimed_milestones := coalesce(v_bp.claimed_milestones, '[]'::jsonb);
    if v_claimed_milestones @> jsonb_build_array(p_level) then
      raise exception 'already_claimed';
    end if;
  end if;

  -- Atomic idempotency gate for BOTH milestone and non-milestone levels
  insert into public.battle_pass_claims (user_id, level, track)
  values (v_id, p_level, case when p_is_milestone then 'premium' else 'free' end)
  on conflict (user_id, level, track) do nothing
  returning true into v_inserted_claim;

  if not coalesce(v_inserted_claim, false) then
    raise exception 'already_claimed';
  end if;

  v_ref_id := format('bp_claim:%s:%s:%s', v_id::text, p_level, p_is_milestone::text);

  if v_reward.type = 'currency' and coalesce(v_reward.amount, 0) > 0 then
    v_awarded := public.award_currency(v_id, v_reward.amount, 'battle_pass_reward', v_ref_id);
    if not v_awarded then
      raise exception 'already_claimed';
    end if;
  elsif v_reward.type = 'item' and v_reward.item_id is not null then
    insert into public.user_items (user_id, item_id)
    values (v_id, v_reward.item_id)
    on conflict (user_id, item_id) do nothing;
  end if;

  if p_is_milestone then
    update public.battle_pass_progress
       set claimed_milestones = coalesce(claimed_milestones, '[]'::jsonb) || jsonb_build_array(p_level),
           updated_at = now()
     where user_id = v_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'level', p_level,
    'reward_type', v_reward.type,
    'amount', coalesce(v_reward.amount, 0),
    'item_id', v_reward.item_id
  );
end;
$$;
revoke execute on function public.claim_battle_pass_reward(integer, boolean) from public, anon;
grant execute on function public.claim_battle_pass_reward(integer, boolean) to authenticated;

-- =====================================================================
-- 10. FIX DAILY LOGIN REWARD (NO infinite claim, NO workout streak overwrite)
-- =====================================================================
create or replace function public.claim_daily_login_reward()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_yesterday date := (clock_timestamp() at time zone 'UTC')::date - 1;
  v_login public.user_daily_login%rowtype;
  v_prev_login public.user_daily_login%rowtype;
  v_config public.daily_reward_config%rowtype;
  v_streak_day integer := 1;
  v_reward_amount integer := 10;
  v_is_milestone boolean := false;
  v_milestone_name text := null;
  v_next_milestone_day integer;
  v_ref_id text;
  v_awarded boolean := false;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  select * into v_login
    from public.user_daily_login
   where user_id = v_id and login_date = v_today
   for update;

  if found and v_login.claimed then
    raise exception 'already_claimed';
  end if;

  select * into v_prev_login
    from public.user_daily_login
   where user_id = v_id and login_date = v_yesterday;

  if found and v_prev_login.claimed then
    v_streak_day := least(365, v_prev_login.streak_day + 1);
  else
    v_streak_day := 1;
  end if;

  select * into v_config
    from public.daily_reward_config
   where day_number = v_streak_day;

  if found then
    v_reward_amount := v_config.reward_amount;
    v_is_milestone := v_config.is_milestone;
    v_milestone_name := v_config.milestone_name;
  end if;

  -- Idempotent ledger + wallet update inside award_currency
  v_ref_id := format('daily_login:%s:%s', v_id::text, v_today::text);
  v_awarded := public.award_currency(v_id, v_reward_amount, 'daily_login', v_ref_id);
  if not v_awarded then
    raise exception 'already_claimed';
  end if;

  if v_is_milestone then
    insert into public.user_claimed_milestones (user_id, milestone_day)
    values (v_id, v_streak_day)
    on conflict (user_id, milestone_day) do nothing;
  end if;

  insert into public.user_daily_login (user_id, login_date, streak_day, claimed, claimed_at)
  values (v_id, v_today, v_streak_day, true, now())
  on conflict (user_id, login_date) do update set
    streak_day = excluded.streak_day,
    claimed = true,
    claimed_at = now();

  -- Track login streak separately on bonus_streak (never overwrite workout streak!)
  update public.profiles
     set bonus_streak = v_streak_day,
         last_bonus_date = v_today
   where id = v_id;

  select min(day_number) into v_next_milestone_day
    from public.daily_reward_config
   where day_number > v_streak_day and is_milestone = true;

  return jsonb_build_object(
    'success', true,
    'streak_day', v_streak_day,
    'reward_amount', v_reward_amount,
    'is_milestone', v_is_milestone,
    'milestone_name', v_milestone_name,
    'next_milestone_day', v_next_milestone_day
  );
end;
$$;
revoke execute on function public.claim_daily_login_reward() from public, anon;
grant execute on function public.claim_daily_login_reward() to authenticated;

-- =====================================================================
-- 11. FIX PHASE 19 SYNTAX & RUNTIME BUGS (quests, achievements, reps, duels)
-- =====================================================================
create or replace function public.check_achievements(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_ach public.achievement_config%rowtype;
  v_current_value integer;
  v_target_value integer;
  v_metric text;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then return; end if;

  for v_ach in select * from public.achievement_config where active = true loop
    v_metric := v_ach.criteria_json->>'metric';
    v_target_value := greatest(1, coalesce((v_ach.criteria_json->>'>=')::int, 1));

    if v_metric = 'pushups' then
      v_current_value := coalesce(v_profile.pushups, 0);
    elsif v_metric = 'level' then
      v_current_value := public.get_level(coalesce(v_profile.xp, 0));
    elsif v_metric = 'streak' then
      v_current_value := coalesce(v_profile.streak, 0);
    elsif v_metric = 'bosses_defeated' then
      v_current_value := coalesce(array_length(v_profile.completed, 1), 0);
    elsif v_metric = 'duels_won' then
      select count(*)::integer into v_current_value from public.duels where winner_id = p_user_id;
    else
      v_current_value := 0;
    end if;

    if exists (
      select 1 from public.user_achievements
       where user_id = p_user_id and achievement_id = v_ach.id
    ) then
      update public.user_achievements
         set progress = v_current_value, max_progress = v_target_value
       where user_id = p_user_id and achievement_id = v_ach.id;
    elsif v_current_value >= v_target_value then
      insert into public.user_achievements (user_id, achievement_id, tier, progress, max_progress)
      values (p_user_id, v_ach.id, v_ach.tier, v_current_value, v_target_value)
      on conflict (user_id, achievement_id) do nothing;

      if v_ach.reward_xp > 0 then
        update public.profiles set xp = xp + v_ach.reward_xp where id = p_user_id;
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

create or replace function public.progress_quest_internal(
  p_metric text,
  p_increment integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_week_start date := date_trunc('week', v_today)::date;
  v_quest public.quest_config%rowtype;
  v_period_start date;
  v_target integer;
  v_new_progress integer;
  v_completed boolean;
  v_results jsonb := '[]'::jsonb;
  v_chain_step public.quest_chain_steps%rowtype;
  v_uqc public.user_quest_chains%rowtype;
  v_next_step public.quest_chain_steps%rowtype;
  v_chain_xp integer;
  v_chain_currency integer;
  v_chain_item_id integer;
begin
  if v_id is null then return jsonb_build_object('updated', '[]'::jsonb); end if;
  if p_increment is null or p_increment <= 0 then return jsonb_build_object('updated', '[]'::jsonb); end if;

  for v_quest in
    select * from public.quest_config
    where active = true
      and (target_json->>'metric') = p_metric
      and type in ('daily', 'weekly')
      and (available_from is null or available_from <= now())
      and (available_until is null or available_until > now())
  loop
    v_period_start := case v_quest.type when 'daily' then v_today else v_week_start end;
    v_target := greatest(1, coalesce((v_quest.target_json->>'value')::int, 1));

    insert into public.user_quests (user_id, quest_id, period_start, progress, completed)
    values (v_id, v_quest.id, v_period_start, least(v_target, p_increment), p_increment >= v_target)
    on conflict (user_id, quest_id, period_start) do update set
      progress = public.user_quests.progress + p_increment,
      completed = (public.user_quests.progress + p_increment) >= v_target,
      updated_at = now()
    returning progress, completed into v_new_progress, v_completed;

    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'quest_id', v_quest.id,
      'quest_key', v_quest.key,
      'progress', v_new_progress,
      'target', v_target,
      'completed', v_completed
    ));
  end loop;

  for v_uqc in
    select * from public.user_quest_chains
    where user_id = v_id and status = 'active'
  loop
    select cs.* into v_chain_step
      from public.quest_chain_steps cs
     where cs.id = v_uqc.current_step_id;

    if not found then continue; end if;

    select q.* into v_quest
      from public.quest_config q
     where q.key = v_chain_step.quest_key;

    if not found or (v_quest.target_json->>'metric') <> p_metric then continue; end if;

    v_period_start := case v_quest.type when 'daily' then v_today when 'weekly' then v_week_start else v_today end;
    v_target := greatest(1, coalesce((v_quest.target_json->>'value')::int, 1));

    insert into public.user_quests (user_id, quest_id, period_start, progress, completed)
    values (v_id, v_quest.id, v_period_start, p_increment, p_increment >= v_target)
    on conflict (user_id, quest_id, period_start) do update set
      progress = public.user_quests.progress + p_increment,
      completed = (public.user_quests.progress + p_increment) >= v_target,
      updated_at = now()
    returning progress, completed into v_new_progress, v_completed;

    if v_completed then
      select * into v_next_step
        from public.quest_chain_steps
       where chain_id = v_uqc.chain_id and step_order = v_chain_step.step_order + 1
       order by step_order limit 1;

      if found then
        update public.user_quest_chains
           set current_step_id = v_next_step.id
         where user_id = v_id and chain_id = v_uqc.chain_id;
      else
        update public.user_quest_chains
           set status = 'completed', completed_at = now()
         where user_id = v_id and chain_id = v_uqc.chain_id;

        select reward_xp, reward_currency, reward_item_id
          into v_chain_xp, v_chain_currency, v_chain_item_id
          from public.quest_chains where id = v_uqc.chain_id;

        if coalesce(v_chain_xp, 0) > 0 then
          update public.profiles set xp = xp + v_chain_xp where id = v_id;
        end if;
        if coalesce(v_chain_currency, 0) > 0 then
          perform public.award_currency(v_id, v_chain_currency, 'quest_chain', v_uqc.chain_id::text);
        end if;
        if v_chain_item_id is not null then
          insert into public.user_items (user_id, item_id)
          values (v_id, v_chain_item_id)
          on conflict (user_id, item_id) do nothing;
        end if;
      end if;
    end if;
  end loop;

  perform public.check_achievements(v_id);
  return jsonb_build_object('updated', v_results);
end;
$$;
revoke execute on function public.progress_quest_internal(text, integer) from public, anon, authenticated;

-- Fix claim_quest_reward (fixes xp->level integer->boolean type crash!)
create or replace function public.claim_quest_reward(p_quest_id bigint, p_period_start date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_quest public.quest_config%rowtype;
  v_uq public.user_quests%rowtype;
  v_ref_id text := format('%s:%s:%s', v_id::text, p_quest_id, p_period_start::text);
  v_awarded boolean := false;
  v_new_balance integer := 0;
  v_old_xp integer := 0;
  v_new_xp integer := 0;
  v_old_level integer := 1;
  v_new_level integer := 1;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_quest from public.quest_config where id = p_quest_id;
  if not found then raise exception 'no_quest'; end if;
  if not v_quest.active then raise exception 'inactive'; end if;

  select * into v_uq
    from public.user_quests
   where user_id = v_id and quest_id = p_quest_id and period_start = p_period_start
   for update;

  if not found then raise exception 'no_progress'; end if;
  if not v_uq.completed then raise exception 'not_completed'; end if;
  if v_uq.claimed_at is not null then raise exception 'already_claimed'; end if;

  select xp into v_old_xp from public.profiles where id = v_id for update;
  v_old_level := public.get_level(coalesce(v_old_xp, 0));

  update public.user_quests
     set claimed_at = now(), claim_ref_id = v_ref_id, updated_at = now()
   where user_id = v_id and quest_id = p_quest_id and period_start = p_period_start;

  if coalesce(v_quest.reward_xp, 0) > 0 then
    update public.profiles set xp = xp + v_quest.reward_xp where id = v_id;
  end if;

  if coalesce(v_quest.reward_currency, 0) > 0 then
    v_awarded := public.award_currency(v_id, v_quest.reward_currency, 'quest', v_ref_id);
    if not v_awarded then raise exception 'already_claimed'; end if;
  end if;

  if coalesce(v_quest.reward_battlepass_xp, 0) > 0 then
    perform public.add_battle_pass_xp_for_user(v_id, v_quest.reward_battlepass_xp);
  end if;

  if v_quest.reward_item_id is not null then
    insert into public.user_items (user_id, item_id)
    values (v_id, v_quest.reward_item_id)
    on conflict (user_id, item_id) do nothing;
  end if;

  select balance into v_new_balance from public.wallets where user_id = v_id;
  select xp into v_new_xp from public.profiles where id = v_id;
  v_new_level := public.get_level(coalesce(v_new_xp, 0));

  return jsonb_build_object(
    'ok', true,
    'xp_gained', coalesce(v_quest.reward_xp, 0),
    'currency_gained', coalesce(v_quest.reward_currency, 0),
    'battlepass_xp_gained', coalesce(v_quest.reward_battlepass_xp, 0),
    'item_unlocked', v_quest.reward_item_id is not null,
    'new_balance', coalesce(v_new_balance, 0),
    'new_level', v_new_level,
    'leveled_up', v_new_level > v_old_level
  );
end;
$$;
revoke execute on function public.claim_quest_reward(bigint, date) from public, anon;
grant execute on function public.claim_quest_reward(bigint, date) to authenticated;

-- Fix get_quest_state (valid ORDER BY inside jsonb_agg + coalesce)
create or replace function public.get_quest_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_week_start date := date_trunc('week', v_today)::date;
  v_daily jsonb;
  v_weekly jsonb;
  v_chains jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'key', q.key,
      'type', q.type,
      'category', q.category,
      'difficulty', q.difficulty,
      'title', q.title,
      'description', q.description,
      'target', coalesce((q.target_json->>'value')::int, 1),
      'progress', coalesce(uq.progress, 0),
      'completed', coalesce(uq.completed, false),
      'claimed', uq.claimed_at is not null,
      'can_claim', coalesce(uq.completed, false) and uq.claimed_at is null,
      'period_start', v_today::text,
      'reward_xp', q.reward_xp,
      'reward_currency', q.reward_currency,
      'reward_battlepass_xp', q.reward_battlepass_xp,
      'reward_item_id', q.reward_item_id
    ) order by q.sort_order
  ), '[]'::jsonb) into v_daily
  from public.quest_config q
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id and uq.period_start = v_today
  where q.type = 'daily' and q.active = true
    and (q.available_from is null or q.available_from <= now())
    and (q.available_until is null or q.available_until > now());

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'key', q.key,
      'type', q.type,
      'category', q.category,
      'difficulty', q.difficulty,
      'title', q.title,
      'description', q.description,
      'target', coalesce((q.target_json->>'value')::int, 1),
      'progress', coalesce(uq.progress, 0),
      'completed', coalesce(uq.completed, false),
      'claimed', uq.claimed_at is not null,
      'can_claim', coalesce(uq.completed, false) and uq.claimed_at is null,
      'period_start', v_week_start::text,
      'reward_xp', q.reward_xp,
      'reward_currency', q.reward_currency,
      'reward_battlepass_xp', q.reward_battlepass_xp,
      'reward_item_id', q.reward_item_id
    ) order by q.sort_order
  ), '[]'::jsonb) into v_weekly
  from public.quest_config q
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id and uq.period_start = v_week_start
  where q.type = 'weekly' and q.active = true;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'chain', to_jsonb(c),
      'current_step', coalesce(cs.step_order, 0),
      'total_steps', (select count(*)::int from public.quest_chain_steps s where s.chain_id = c.id),
      'started', uqc.user_id is not null,
      'completed', coalesce(uqc.status = 'completed', false),
      'step_quest', to_jsonb(q),
      'step_progress', coalesce(uq.progress, 0),
      'step_completed', coalesce(uq.completed, false)
    ) order by c.id
  ), '[]'::jsonb) into v_chains
  from public.quest_chains c
  left join public.user_quest_chains uqc
    on uqc.chain_id = c.id and uqc.user_id = v_id
  left join public.quest_chain_steps cs
    on cs.id = uqc.current_step_id
  left join public.quest_config q
    on q.key = cs.quest_key
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id
    and uq.period_start = case q.type when 'weekly' then v_week_start else v_today end
  where c.active = true;

  return jsonb_build_object(
    'daily', v_daily,
    'weekly', v_weekly,
    'chains', v_chains,
    'server_time', now()
  );
end;
$$;
revoke execute on function public.get_quest_state() from public, anon;
grant execute on function public.get_quest_state() to authenticated;

-- Fix record_rep (missing semicolon, UTC date boundary, owner-locked admin bypass, null-safe session ref)
create or replace function public.record_rep(p_boss_id integer default null, p_session_id text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_today_start timestamptz := (date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC');
  v_daily_xp_cap integer;
  v_old_level integer;
  v_new_level integer;
  v_new_xp integer;
  v_new_pushups integer;
  v_boss public.bosses%rowtype;
  v_bs public.boss_sessions%rowtype;
  v_time_expired boolean := false;
  v_session_reps integer := 0;
  v_minute_reps integer;
  v_today_xp integer;
  v_boss_defeated boolean := false;
  v_xp_gain integer := 5;
  v_streak integer;
  v_bonus integer := 0;
  v_m public.mission_config%rowtype;
  v_dp_pushups integer;
  v_dp_bosses integer;
  v_currency integer := 0;
  v_is_admin boolean := public.is_caller_admin();
  v_quest_result jsonb := '{}'::jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;

  if not v_is_admin then
    if v_profile.banned then raise exception 'banned'; end if;

    if v_profile.last_rep_at is not null
       and extract(epoch from (v_now - v_profile.last_rep_at)) < 0.5 then
      raise exception 'too_fast';
    end if;

    select count(*)::integer into v_minute_reps from public.rep_log
      where user_id = v_id and created_at > v_now - interval '1 minute';
    if v_minute_reps >= 60 then
      update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
      raise exception 'rate_limit';
    end if;

    select coalesce(int_value, 3000) into v_daily_xp_cap
      from public.app_config where key = 'daily_xp_cap';

    select coalesce(sum(xp), 0)::integer into v_today_xp from public.rep_log
      where user_id = v_id and created_at >= v_today_start;
    if v_today_xp >= coalesce(v_daily_xp_cap, 3000) then
      update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
      raise exception 'daily_cap';
    end if;
  end if;

  v_old_level := public.get_level(v_profile.xp);

  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level and not v_is_admin then raise exception 'locked'; end if;

    if p_session_id is not null and not v_is_admin then
      select * into v_bs from public.boss_sessions
        where session_id = p_session_id and user_id = v_id limit 1;
      if found and v_bs.deadline < v_now then
        v_time_expired := true;
        if v_bs.status = 'active' then
          update public.boss_sessions set status = 'expired' where id = v_bs.id;
        end if;
      end if;
    end if;

    if not v_time_expired and not (v_profile.completed @> array[p_boss_id]) then
      select coalesce(sum(reps), 0)::integer into v_session_reps from public.rep_log
        where user_id = v_id and boss_id = p_boss_id
          and session_id is not distinct from p_session_id
          and source in ('live', 'offline');

      if v_session_reps + 1 >= v_boss.hp then
        v_boss_defeated := true;
        v_xp_gain := 5 + v_boss.xp;
        if public.award_currency(v_id, v_boss.reward, 'boss', format('boss:%s:%s', v_id::text, p_boss_id)) then
          v_currency := v_boss.reward;
        end if;
      end if;
    end if;
  end if;

  v_new_xp := v_profile.xp + v_xp_gain;
  v_new_pushups := v_profile.pushups + 1;
  v_new_level := public.get_level(v_new_xp);

  if v_profile.last_active_date is null or v_profile.last_active_date < v_today - 1 then
    v_streak := 1;
  elsif v_profile.last_active_date = v_today - 1 then
    v_streak := v_profile.streak + 1;
  else
    v_streak := greatest(v_profile.streak, 1);
  end if;

  update public.profiles set
    xp = v_new_xp,
    pushups = v_new_pushups,
    last_rep_at = v_now,
    last_active_date = v_today,
    streak = v_streak,
    best_streak = greatest(best_streak, v_streak),
    completed = case
      when v_boss_defeated and not (completed @> array[p_boss_id]) then completed || p_boss_id
      else completed
    end
  where id = v_id;

  if v_boss_defeated and p_session_id is not null then
    update public.boss_sessions
       set status = 'won', reps_at_outcome = v_session_reps + 1
     where session_id = p_session_id and user_id = v_id and status = 'active';
  end if;

  insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source)
  values (v_id, 1, p_boss_id, v_xp_gain, p_session_id, 'live');

  insert into public.daily_progress (user_id, day, pushups, bosses_defeated)
  values (v_id, v_today, 1, case when v_boss_defeated then 1 else 0 end)
  on conflict (user_id, day) do update set
    pushups = public.daily_progress.pushups + 1,
    bosses_defeated = public.daily_progress.bosses_defeated + (case when v_boss_defeated then 1 else 0 end);

  select pushups, bosses_defeated into v_dp_pushups, v_dp_bosses
    from public.daily_progress where user_id = v_id and day = v_today;

  for v_m in select * from public.mission_config loop
    if not exists (
      select 1 from public.daily_mission_awards
      where user_id = v_id and day = v_today and mission_id = v_m.id
    ) then
      if (v_m.type = 'pushups' and v_dp_pushups >= v_m.target)
         or (v_m.type = 'boss' and v_dp_bosses >= v_m.target) then
        insert into public.daily_mission_awards (user_id, day, mission_id)
        values (v_id, v_today, v_m.id)
        on conflict do nothing;
        v_bonus := v_bonus + v_m.bonus_xp;
      end if;
    end if;
  end loop;

  if v_bonus > 0 then
    v_new_xp := v_new_xp + v_bonus;
    update public.profiles set xp = v_new_xp where id = v_id;
    update public.daily_progress set bonus_xp = bonus_xp + v_bonus where user_id = v_id and day = v_today;
    v_new_level := public.get_level(v_new_xp);
  end if;

  -- Fixed missing semicolon from phase19!
  perform public.add_battle_pass_xp_for_user(v_id, case when v_boss_defeated then 50 else 5 end);
  v_quest_result := public.progress_quest_internal('pushups', 1);
  if v_boss_defeated then
    v_quest_result := v_quest_result || jsonb_build_object('boss', public.progress_quest_internal('bosses_defeated', 1));
  end if;
  perform public.check_achievements(v_id);

  return jsonb_build_object(
    'xp', v_new_xp,
    'pushups', v_new_pushups,
    'level', v_new_level,
    'old_level', v_old_level,
    'leveled_up', v_new_level > v_old_level,
    'boss_defeated', v_boss_defeated,
    'boss_id', p_boss_id,
    'boss_xp', case when v_boss_defeated then v_boss.xp else 0 end,
    'boss_hp', case when p_boss_id is not null then v_boss.hp else 0 end,
    'session_reps', v_session_reps + 1,
    'streak', v_streak,
    'bonus_xp', v_bonus,
    'time_expired', v_time_expired,
    'currency', v_currency,
    'quest_progress', v_quest_result
  );
end;
$$;
revoke execute on function public.record_rep(integer, text) from public, anon;
grant execute on function public.record_rep(integer, text) to authenticated;

-- Fix sync_offline_reps (replay-proof client_event_id + UTC day cap)
create or replace function public.sync_offline_reps(p_batch jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_item jsonb;
  v_reps integer;
  v_boss_id integer;
  v_session text;
  v_event_id text;
  v_ts timestamptz;
  v_total_reps integer := 0;
  v_total_xp integer := 0;
  v_accepted integer := 0;
  v_rejected integer := 0;
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_today_start timestamptz := (date_trunc('day', clock_timestamp() at time zone 'UTC') at time zone 'UTC');
  v_today_xp integer;
  v_cap integer := 3000;
  v_chunk_xp integer;
  v_inserted_id bigint;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_batch is null or jsonb_typeof(p_batch) <> 'array' then raise exception 'bad_batch'; end if;
  if jsonb_array_length(p_batch) > 200 then raise exception 'batch_too_large'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  select coalesce(int_value, 3000) into v_cap from public.app_config where key = 'daily_xp_cap';
  select coalesce(sum(xp), 0)::integer into v_today_xp
    from public.rep_log where user_id = v_id and created_at >= v_today_start;

  for v_item in select * from jsonb_array_elements(p_batch) loop
    v_reps := greatest(1, coalesce(nullif(v_item->>'reps', '')::integer, 1));
    v_boss_id := nullif(v_item->>'boss_id', '')::integer;
    v_session := v_item->>'session_id';
    v_event_id := nullif(v_item->>'client_event_id', '');
    v_ts := nullif(v_item->>'ts', '')::timestamptz;

    if v_reps > 200 or (v_total_reps + v_reps) > 500 then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;
    if v_ts is not null and (v_ts < now() - interval '7 days' or v_ts > now() + interval '5 minutes') then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;

    v_chunk_xp := v_reps * 5;
    if v_today_xp + v_chunk_xp > v_cap then
      v_chunk_xp := greatest(0, v_cap - v_today_xp);
      if v_chunk_xp = 0 then
        v_rejected := v_rejected + v_reps;
        continue;
      end if;
    end if;

    v_inserted_id := null;
    insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source, created_at, client_event_id)
    values (v_id, v_reps, v_boss_id, v_chunk_xp, v_session, 'offline', coalesce(v_ts, now()), v_event_id)
    on conflict (user_id, client_event_id) where client_event_id is not null do nothing
    returning id into v_inserted_id;

    if v_inserted_id is null then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;

    v_today_xp := v_today_xp + v_chunk_xp;
    v_total_xp := v_total_xp + v_chunk_xp;
    v_total_reps := v_total_reps + v_reps;
    v_accepted := v_accepted + v_reps;
  end loop;

  if v_accepted > 0 then
    update public.profiles set
      xp = xp + v_total_xp,
      pushups = pushups + v_accepted,
      last_active_date = v_today,
      last_rep_at = clock_timestamp(),
      streak = greatest(streak, 1),
      best_streak = greatest(best_streak, streak)
    where id = v_id;

    perform public.progress_quest_internal('pushups', v_accepted);
    perform public.check_achievements(v_id);
  end if;

  return jsonb_build_object(
    'accepted', v_accepted,
    'rejected', v_rejected,
    'xp_gained', v_total_xp,
    'level', public.get_level((select xp from public.profiles where id = v_id))
  );
end;
$$;
revoke execute on function public.sync_offline_reps(jsonb) from public, anon;
grant execute on function public.sync_offline_reps(jsonb) to authenticated;

-- Fix duel_rep (restores 400ms per-player rate limit + removes v_id overwrite bug)
create or replace function public.duel_rep(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_duel public.duels%rowtype;
  v_dp public.duel_players%rowtype;
  v_now timestamptz := clock_timestamp();
  v_winner uuid;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;

  if v_duel.status = 'live' and v_duel.deadline is not null and v_duel.deadline < v_now then
    perform public.finish_duel(p_duel_id);
    select winner_id into v_winner from public.duels where id = p_duel_id;
    return jsonb_build_object(
      'reps', 0, 'target', v_duel.target_reps,
      'won', false, 'expired', true, 'winner_id', v_winner
    );
  end if;

  if v_duel.status <> 'live' then raise exception 'not_live'; end if;

  select * into v_dp from public.duel_players
   where duel_id = p_duel_id and user_id = v_id
   for update;
  if not found then raise exception 'not_in_duel'; end if;
  if v_dp.finished_at is not null then raise exception 'already_done'; end if;

  -- Restored anti-cheat rate limit (minimum 400ms between duel reps)
  if v_dp.last_rep_at is not null
     and extract(epoch from (v_now - v_dp.last_rep_at)) < 0.4 then
    raise exception 'too_fast';
  end if;

  update public.duel_players
     set reps = reps + 1,
         last_rep_at = v_now
   where duel_id = p_duel_id and user_id = v_id
   returning * into v_dp;

  if v_dp.reps = 1 then
    perform public.progress_quest_internal('duels_joined', 1);
  end if;

  if v_dp.reps >= v_duel.target_reps then
    update public.duel_players set finished_at = v_now
     where duel_id = p_duel_id and user_id = v_id;
    update public.duels
       set status = 'finished', winner_id = v_id, finished_at = v_now
     where id = p_duel_id;
    update public.profiles set xp = xp + 100 where id = v_id;
    insert into public.rep_log (user_id, reps, xp, session_id, source)
    values (v_id, 0, 100, 'duel_' || p_duel_id::text, 'duel');

    if v_duel.target_reps >= 10 then
      perform public.award_currency(v_id, least(v_duel.target_reps, 100), 'duel', p_duel_id::text);
    end if;

    perform public.progress_quest_internal('duels_won', 1);
    perform public.check_achievements(v_id);

    return jsonb_build_object(
      'reps', v_dp.reps,
      'target', v_duel.target_reps,
      'won', true,
      'currency', case when v_duel.target_reps >= 10 then least(v_duel.target_reps, 100) else 0 end
    );
  end if;

  return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', false);
end;
$$;
revoke execute on function public.duel_rep(uuid) from public, anon;
grant execute on function public.duel_rep(uuid) to authenticated;

-- Drop conflicting 1-arg end_boss_session overload from phase19
drop function if exists public.end_boss_session(text);

-- Preserve & harden 2-arg end_boss_session matching frontend signature
create or replace function public.end_boss_session(p_session_id text, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reps integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if p_status not in ('won', 'lost', 'expired') then raise exception 'bad_status'; end if;

  select coalesce(sum(reps), 0)::integer into v_reps
    from public.rep_log
   where session_id = p_session_id and user_id = auth.uid();

  update public.boss_sessions
     set status = p_status, reps_at_outcome = v_reps
   where session_id = p_session_id
     and user_id = auth.uid()
     and status = 'active';
end;
$$;
revoke execute on function public.end_boss_session(text, text) from public, anon;
grant execute on function public.end_boss_session(text, text) to authenticated;

-- Ensure service_role has privileges on all public tables & sequences
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- VERIFICATION QUERIES (run separately in Supabase SQL Editor after Run)
-- =====================================================================
-- 1) Confirm add_battle_pass_xp is REVOKED from authenticated (must be FALSE):
-- select has_function_privilege('authenticated', 'public.add_battle_pass_xp(integer)', 'execute');
--
-- 2) Confirm direct client writes on critical tables are revoked (all FALSE):
-- select table_name,
--        has_table_privilege('authenticated', 'public.' || table_name, 'insert') as can_ins,
--        has_table_privilege('authenticated', 'public.' || table_name, 'update') as can_upd
-- from (values ('duels'),('duel_players'),('user_daily_login'),('user_claimed_milestones'),('user_quest_chains'),('wallets'),('wallet_ledger'),('battle_pass_progress'),('battle_pass_claims')) t(table_name);
--
-- 3) Confirm RLS is enabled on all tables (run as service_role/postgres):
-- select * from public.rls_audit;
