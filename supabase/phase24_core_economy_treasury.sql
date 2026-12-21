-- =====================================================================
-- PUSHUP LEGENDS — Phase 24: Core Economy (5-Bucket YADRO Wallet),
-- Double-Entry Treasury Pools, Reconciliation Snapshots & Welcome Bonus
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER phase23_hotfix_security.sql.
-- Zero existing balances, users, items, or history are deleted.
-- =====================================================================

-- =====================================================================
-- 1. EXTEND public.wallets WITH 5 ACCOUNTING BUCKETS
-- =====================================================================
alter table public.wallets
  add column if not exists earned_balance bigint not null default 0,
  add column if not exists purchased_balance bigint not null default 0,
  add column if not exists bonus_balance bigint not null default 0,
  add column if not exists locked_balance bigint not null default 0,
  add column if not exists refundable_balance bigint not null default 0,
  add column if not exists lifetime_spent bigint not null default 0,
  add column if not exists updated_at timestamptz not null default now();

-- Backfill existing balances safely into earned_balance ONLY once
-- (never double-counts when re-running this migration)
update public.wallets
   set earned_balance = greatest(0, balance),
       updated_at = now()
 where balance > 0
   and earned_balance = 0
   and purchased_balance = 0
   and bonus_balance = 0
   and refundable_balance = 0;

-- Ensure non-negative invariants
alter table public.wallets drop constraint if exists wallets_buckets_nonneg;
alter table public.wallets
  add constraint wallets_buckets_nonneg check (
    balance >= 0
    and earned_balance >= 0
    and purchased_balance >= 0
    and bonus_balance >= 0
    and locked_balance >= 0
    and refundable_balance >= 0
    and lifetime_spent >= 0
  );

-- =====================================================================
-- 2. EXTEND public.wallet_ledger WITH DOUBLE-ENTRY METADATA
-- =====================================================================
alter table public.wallet_ledger
  add column if not exists bucket text not null default 'earned',
  add column if not exists balance_after bigint,
  add column if not exists treasury_account text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

alter table public.wallet_ledger drop constraint if exists wallet_ledger_bucket_check;
alter table public.wallet_ledger
  add constraint wallet_ledger_bucket_check check (
    bucket in ('earned', 'purchased', 'bonus', 'locked', 'refundable')
  );

alter table public.wallet_ledger drop constraint if exists wallet_ledger_reason_check;
alter table public.wallet_ledger
  add constraint wallet_ledger_reason_check check (
    reason in (
      'boss', 'boss_win',
      'duel', 'duel_win', 'duel_stake', 'duel_refund',
      'shop', 'purchase',
      'admin', 'admin_grant', 'admin_adjust',
      'daily', 'daily_login',
      'referral',
      'quest', 'quest_chain',
      'achievement',
      'battle_pass', 'battle_pass_premium', 'battle_pass_reward',
      'welcome_bonus', 'combo_bonus',
      'payment_credit', 'payment_refund'
    )
  );

create index if not exists wallet_ledger_user_created_idx
  on public.wallet_ledger (user_id, created_at desc);

create index if not exists wallet_ledger_bucket_created_idx
  on public.wallet_ledger (bucket, created_at desc);

-- =====================================================================
-- 3. CORE TREASURY ACCOUNTS & RECONCILIATION SNAPSHOTS (server-only)
-- =====================================================================
create table if not exists public.treasury_accounts (
  code text primary key,
  label text not null,
  balance bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.treasury_accounts enable row level security;
revoke all on public.treasury_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.treasury_accounts to service_role;

insert into public.treasury_accounts (code, label) values
  ('reward_pool', 'O‘yin mukofotlari fondi (Boss/Duel/Quest/BP)'),
  ('bonus_pool', 'Bonus va xush kelibsiz fondi'),
  ('sales_sink', 'Do‘kon va Premium Battle Pass tushumi'),
  ('escrow_pool', 'Muzlatilgan duel garovlari'),
  ('admin_mint', 'Admin tuzatishlari hisobi'),
  ('refund_pool', 'Qaytariladigan to‘lovlar fondi')
on conflict (code) do nothing;

create table if not exists public.treasury_snapshots (
  id bigserial primary key,
  taken_by uuid references public.profiles(id) on delete set null,
  wallet_count integer not null default 0,
  total_user_spendable bigint not null default 0,
  total_user_locked bigint not null default 0,
  total_earned_bucket bigint not null default 0,
  total_purchased_bucket bigint not null default 0,
  total_bonus_bucket bigint not null default 0,
  total_refundable_bucket bigint not null default 0,
  bucket_sum_mismatch bigint not null default 0,
  ledger_net_sum bigint not null default 0,
  wallet_ledger_drift bigint not null default 0,
  minted_today bigint not null default 0,
  spent_today bigint not null default 0,
  created_at timestamptz not null default now()
);

alter table public.treasury_snapshots enable row level security;
revoke all on public.treasury_snapshots from public, anon, authenticated;
grant select, insert, update, delete on public.treasury_snapshots to service_role;

-- Helper: record a treasury pool movement (internal only)
create or replace function public.record_treasury_flow(p_code text, p_delta bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_code is null or p_delta = 0 then
    return;
  end if;
  insert into public.treasury_accounts (code, label, balance, updated_at)
  values (p_code, p_code, p_delta, now())
  on conflict (code) do update
    set balance = public.treasury_accounts.balance + excluded.balance,
        updated_at = now();
end;
$$;
revoke execute on function public.record_treasury_flow(text, bigint) from public, anon, authenticated;

-- Helper: map reason to default bucket & treasury account
create or replace function public.classify_yadro_reason(p_reason text)
returns table(bucket text, treasury_account text)
language sql
immutable
as $$
  select
    case
      when p_reason in ('welcome_bonus', 'referral', 'admin', 'admin_grant', 'admin_adjust', 'combo_bonus') then 'bonus'
      when p_reason in ('payment_credit') then 'purchased'
      when p_reason in ('payment_refund') then 'refundable'
      when p_reason in ('duel_stake') then 'locked'
      else 'earned'
    end,
    case
      when p_reason in ('welcome_bonus', 'referral', 'combo_bonus') then 'bonus_pool'
      when p_reason in ('admin', 'admin_grant', 'admin_adjust') then 'admin_mint'
      when p_reason in ('shop', 'purchase', 'battle_pass_premium') then 'sales_sink'
      when p_reason in ('duel_stake', 'duel_refund') then 'escrow_pool'
      when p_reason in ('payment_credit', 'payment_refund') then 'refund_pool'
      else 'reward_pool'
    end;
$$;
revoke execute on function public.classify_yadro_reason(text) from public, anon, authenticated;

-- =====================================================================
-- 4. INTERNAL ATOMIC WALLET ENGINE (bonus -> earned -> refundable -> purchased)
-- =====================================================================
create or replace function public.apply_wallet_debit_internal(
  p_user_id uuid,
  p_amount bigint,
  p_reason text,
  p_ref_id text default null,
  p_note text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_w public.wallets%rowtype;
  v_rem bigint := p_amount;
  v_take_bonus bigint := 0;
  v_take_earned bigint := 0;
  v_take_ref bigint := 0;
  v_take_purch bigint := 0;
  v_new_balance bigint;
  v_cls record;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount';
  end if;

  insert into public.wallets (user_id, updated_at)
  values (p_user_id, now())
  on conflict (user_id) do nothing;

  select * into v_w from public.wallets where user_id = p_user_id for update;

  if v_w.balance < p_amount then
    raise exception 'insufficient_funds';
  end if;

  -- Deterministic spend priority: bonus -> earned -> refundable -> purchased
  v_take_bonus := least(v_w.bonus_balance, v_rem);
  v_rem := v_rem - v_take_bonus;

  v_take_earned := least(v_w.earned_balance, v_rem);
  v_rem := v_rem - v_take_earned;

  v_take_ref := least(v_w.refundable_balance, v_rem);
  v_rem := v_rem - v_take_ref;

  v_take_purch := least(v_w.purchased_balance, v_rem);
  v_rem := v_rem - v_take_purch;

  -- If legacy rows had balance slightly ahead of buckets, absorb safely from earned
  if v_rem > 0 then
    v_take_earned := v_take_earned + least(v_w.earned_balance - v_take_earned, v_rem);
    v_rem := p_amount - (v_take_bonus + v_take_earned + v_take_ref + v_take_purch);
  end if;

  v_new_balance := greatest(0, v_w.balance - p_amount);

  update public.wallets
     set balance = v_new_balance,
         bonus_balance = greatest(0, bonus_balance - v_take_bonus),
         earned_balance = greatest(0, earned_balance - v_take_earned),
         refundable_balance = greatest(0, refundable_balance - v_take_ref),
         purchased_balance = greatest(0, purchased_balance - v_take_purch),
         lifetime_spent = lifetime_spent + p_amount,
         updated_at = now()
   where user_id = p_user_id;

  select * into v_cls from public.classify_yadro_reason(p_reason);

  insert into public.wallet_ledger (
    user_id, delta, reason, ref_id, note, bucket, balance_after, treasury_account, metadata
  ) values (
    p_user_id,
    -p_amount,
    p_reason,
    p_ref_id,
    p_note,
    case
      when v_take_bonus >= v_take_earned and v_take_bonus >= v_take_purch and v_take_bonus > 0 then 'bonus'
      when v_take_purch > v_take_earned then 'purchased'
      else 'earned'
    end,
    v_new_balance,
    v_cls.treasury_account,
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'spent_bonus', v_take_bonus,
      'spent_earned', v_take_earned,
      'spent_refundable', v_take_ref,
      'spent_purchased', v_take_purch
    )
  );

  perform public.record_treasury_flow(v_cls.treasury_account, p_amount);
  return v_new_balance;
end;
$$;
revoke execute on function public.apply_wallet_debit_internal(uuid, bigint, text, text, text, jsonb) from public, anon, authenticated;

-- =====================================================================
-- 5. UPGRADE award_currency() TO MAINTAIN BUCKETS & TREASURY
--    (keeps exact phase23 signature & daily cap invariants)
-- =====================================================================
create or replace function public.award_currency(
  p_user uuid,
  p_delta integer,
  p_reason text,
  p_ref_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_cap integer := 500;
  v_today_earned integer := 0;
  v_inserted boolean := false;
  v_cls record;
  v_new_balance bigint;
begin
  if p_user is null or p_delta is null or p_delta <= 0 then
    return false;
  end if;

  if p_reason in ('boss', 'boss_win', 'duel', 'duel_win') then
    select coalesce(int_value, 500) into v_cap
      from public.app_config where key = 'daily_earned_yadro_cap';

    select coalesce(sum(delta), 0)::integer into v_today_earned
      from public.wallet_ledger
     where user_id = p_user
       and delta > 0
       and reason in ('boss', 'boss_win', 'duel', 'duel_win')
       and created_at >= v_today_start;

    if v_today_earned + p_delta > v_cap then
      return false;
    end if;
  end if;

  insert into public.wallets (user_id, updated_at)
  values (p_user, now())
  on conflict (user_id) do nothing;

  perform 1 from public.wallets where user_id = p_user for update;

  select * into v_cls from public.classify_yadro_reason(p_reason);

  insert into public.wallet_ledger (
    user_id, delta, reason, ref_id, bucket, treasury_account
  ) values (
    p_user, p_delta, p_reason, p_ref_id, v_cls.bucket, v_cls.treasury_account
  )
  on conflict (user_id, reason, ref_id) where ref_id is not null do nothing
  returning true into v_inserted;

  if not coalesce(v_inserted, false) then
    return false;
  end if;

  update public.wallets
     set balance = balance + p_delta,
         earned_balance = earned_balance + case when v_cls.bucket = 'earned' then p_delta else 0 end,
         bonus_balance = bonus_balance + case when v_cls.bucket = 'bonus' then p_delta else 0 end,
         purchased_balance = purchased_balance + case when v_cls.bucket = 'purchased' then p_delta else 0 end,
         refundable_balance = refundable_balance + case when v_cls.bucket = 'refundable' then p_delta else 0 end,
         total_earned = total_earned + p_delta,
         updated_at = now()
   where user_id = p_user
   returning balance into v_new_balance;

  update public.wallet_ledger
     set balance_after = v_new_balance
   where user_id = p_user
     and reason = p_reason
     and ref_id is not distinct from p_ref_id
     and balance_after is null;

  -- Treasury pool decreases when minting rewards/bonuses into circulation
  perform public.record_treasury_flow(v_cls.treasury_account, -p_delta);
  return true;
end;
$$;
revoke execute on function public.award_currency(uuid, integer, text, text) from public, anon, authenticated;

-- =====================================================================
-- 6. UPGRADE admin_adjust_currency() TO SYNC BUCKETS & TREASURY
-- =====================================================================
create or replace function public.admin_adjust_currency(
  p_user_id uuid,
  p_mode text,
  p_amount integer,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_wallet public.wallets%rowtype;
  v_delta bigint;
  v_new_balance bigint;
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  if p_mode not in ('add', 'subtract', 'set') then raise exception 'bad_mode'; end if;
  if p_amount is null or p_amount < 0 or p_amount > 10000000 then raise exception 'bad_amount'; end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then raise exception 'no_user'; end if;

  insert into public.wallets (user_id, updated_at)
  values (p_user_id, now())
  on conflict (user_id) do nothing;

  select * into v_wallet from public.wallets where user_id = p_user_id for update;

  if p_mode = 'add' then
    v_delta := p_amount;
    v_new_balance := v_wallet.balance + p_amount;
    update public.wallets
       set balance = v_new_balance,
           bonus_balance = bonus_balance + p_amount,
           total_earned = total_earned + p_amount,
           updated_at = now()
     where user_id = p_user_id;
  elsif p_mode = 'subtract' then
    if p_amount > v_wallet.balance then
      raise exception 'insufficient_funds';
    end if;
    v_delta := -p_amount;
    v_new_balance := public.apply_wallet_debit_internal(
      p_user_id, p_amount, 'admin_adjust', null, left(coalesce(p_note, ''), 200),
      jsonb_build_object('admin_id', v_admin)
    );
    insert into public.admin_log (admin_id, action, target_user_id, details)
    values (v_admin, 'adjust_currency', p_user_id, format('%s %s (%s)', p_mode, p_amount, left(coalesce(p_note, ''), 120)));
    return jsonb_build_object('ok', true, 'balance', v_new_balance);
  else
    v_delta := p_amount - v_wallet.balance;
    if v_delta < 0 then
      v_new_balance := public.apply_wallet_debit_internal(
        p_user_id, abs(v_delta), 'admin_adjust', null, left(coalesce(p_note, ''), 200),
        jsonb_build_object('admin_id', v_admin, 'mode', 'set')
      );
      insert into public.admin_log (admin_id, action, target_user_id, details)
      values (v_admin, 'adjust_currency', p_user_id, format('%s %s (%s)', p_mode, p_amount, left(coalesce(p_note, ''), 120)));
      return jsonb_build_object('ok', true, 'balance', v_new_balance);
    end if;
    v_new_balance := p_amount;
    update public.wallets
       set balance = v_new_balance,
           bonus_balance = bonus_balance + v_delta,
           total_earned = total_earned + v_delta,
           updated_at = now()
     where user_id = p_user_id;
  end if;

  if v_delta <> 0 then
    insert into public.wallet_ledger (
      user_id, delta, reason, note, admin_id, bucket, balance_after, treasury_account
    ) values (
      p_user_id, v_delta, 'admin_adjust', left(coalesce(p_note, ''), 200), v_admin, 'bonus', v_new_balance, 'admin_mint'
    );
    perform public.record_treasury_flow('admin_mint', -v_delta);
  end if;

  insert into public.admin_log (admin_id, action, target_user_id, details)
  values (v_admin, 'adjust_currency', p_user_id, format('%s %s (%s)', p_mode, p_amount, left(coalesce(p_note, ''), 120)));

  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
revoke execute on function public.admin_adjust_currency(uuid, text, integer, text) from public, anon;
grant execute on function public.admin_adjust_currency(uuid, text, integer, text) to authenticated;

-- =====================================================================
-- 6B. UPGRADE purchase_item() & purchase_battle_pass_premium()
--     TO ROUTE DEBITS THROUGH apply_wallet_debit_internal()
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
  v_ref_id text;
  v_new_balance bigint;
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
    v_new_balance := public.apply_wallet_debit_internal(
      v_id,
      v_price,
      'shop',
      v_ref_id,
      format('item:%s', p_item_id),
      jsonb_build_object('item_id', p_item_id, 'item_name', v_item.name)
    );
  else
    v_new_balance := v_wallet.balance;
  end if;

  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
revoke execute on function public.purchase_item(integer) from public, anon;
grant execute on function public.purchase_item(integer) to authenticated;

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
  if exists (
    select 1 from public.wallet_ledger
     where user_id = v_id and reason = 'battle_pass_premium' and ref_id = v_ref_id
  ) then
    raise exception 'already_processed';
  end if;

  perform public.apply_wallet_debit_internal(
    v_id,
    v_cost,
    'battle_pass_premium',
    v_ref_id,
    'Premium Battle Pass (30 kun)',
    jsonb_build_object('premium_until', v_premium_until::text)
  );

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

-- =====================================================================
-- 7. SERVER-SIDE +100 YADRO WELCOME BONUS (strictly once per account)
-- =====================================================================
create or replace function public.claim_welcome_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_amount integer := 100;
  v_awarded boolean := false;
  v_wallet public.wallets%rowtype;
begin
  if v_id is null then
    raise exception 'unauthenticated';
  end if;

  select coalesce(int_value, 100) into v_amount
    from public.app_config where key = 'welcome_bonus_yadro';

  v_awarded := public.award_currency(
    v_id,
    greatest(0, v_amount),
    'welcome_bonus',
    'welcome:' || v_id::text
  );

  select * into v_wallet from public.wallets where user_id = v_id;

  return jsonb_build_object(
    'awarded', v_awarded,
    'amount', case when v_awarded then v_amount else 0 end,
    'balance', coalesce(v_wallet.balance, 0),
    'earned_balance', coalesce(v_wallet.earned_balance, 0),
    'bonus_balance', coalesce(v_wallet.bonus_balance, 0),
    'purchased_balance', coalesce(v_wallet.purchased_balance, 0),
    'locked_balance', coalesce(v_wallet.locked_balance, 0),
    'refundable_balance', coalesce(v_wallet.refundable_balance, 0)
  );
end;
$$;
revoke execute on function public.claim_welcome_bonus() from public, anon;
grant execute on function public.claim_welcome_bonus() to authenticated;

-- =====================================================================
-- 8. READ-ONLY WALLET RPC FOR AUTHENTICATED CALLER
-- =====================================================================
create or replace function public.get_my_wallet()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_w public.wallets%rowtype;
  v_claimed boolean := false;
begin
  if v_id is null then
    raise exception 'unauthenticated';
  end if;

  insert into public.wallets (user_id, updated_at)
  values (v_id, now())
  on conflict (user_id) do nothing;

  select * into v_w from public.wallets where user_id = v_id;

  select exists (
    select 1 from public.wallet_ledger
     where user_id = v_id
       and reason = 'welcome_bonus'
       and ref_id = 'welcome:' || v_id::text
  ) into v_claimed;

  return jsonb_build_object(
    'user_id', v_w.user_id,
    'balance', v_w.balance,
    'total_earned', v_w.total_earned,
    'earned_balance', v_w.earned_balance,
    'purchased_balance', v_w.purchased_balance,
    'bonus_balance', v_w.bonus_balance,
    'locked_balance', v_w.locked_balance,
    'refundable_balance', v_w.refundable_balance,
    'lifetime_spent', v_w.lifetime_spent,
    'welcome_bonus_claimed', v_claimed,
    'updated_at', v_w.updated_at
  );
end;
$$;
revoke execute on function public.get_my_wallet() from public, anon;
grant execute on function public.get_my_wallet() to authenticated;

-- =====================================================================
-- 9. OWNER-LOCKED TREASURY SUMMARY & RECONCILIATION SNAPSHOT RPCS
-- =====================================================================
create or replace function public.admin_take_treasury_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_today_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_wallet_count integer;
  v_spendable bigint;
  v_locked bigint;
  v_earned bigint;
  v_purchased bigint;
  v_bonus bigint;
  v_refundable bigint;
  v_ledger_net bigint;
  v_minted_today bigint;
  v_spent_today bigint;
  v_bucket_mismatch bigint;
  v_drift bigint;
  v_snap public.treasury_snapshots%rowtype;
begin
  if not public.is_caller_admin() then
    raise exception 'forbidden';
  end if;

  select count(*)::integer,
         coalesce(sum(balance), 0),
         coalesce(sum(locked_balance), 0),
         coalesce(sum(earned_balance), 0),
         coalesce(sum(purchased_balance), 0),
         coalesce(sum(bonus_balance), 0),
         coalesce(sum(refundable_balance), 0)
    into v_wallet_count, v_spendable, v_locked, v_earned, v_purchased, v_bonus, v_refundable
    from public.wallets;

  select coalesce(sum(delta), 0) into v_ledger_net from public.wallet_ledger;

  select coalesce(sum(case when delta > 0 then delta else 0 end), 0),
         coalesce(sum(case when delta < 0 then abs(delta) else 0 end), 0)
    into v_minted_today, v_spent_today
    from public.wallet_ledger
   where created_at >= v_today_start;

  v_bucket_mismatch := v_spendable - (v_earned + v_purchased + v_bonus + v_refundable);
  v_drift := v_spendable - v_ledger_net;

  insert into public.treasury_snapshots (
    taken_by, wallet_count, total_user_spendable, total_user_locked,
    total_earned_bucket, total_purchased_bucket, total_bonus_bucket, total_refundable_bucket,
    bucket_sum_mismatch, ledger_net_sum, wallet_ledger_drift,
    minted_today, spent_today
  ) values (
    auth.uid(), v_wallet_count, v_spendable, v_locked,
    v_earned, v_purchased, v_bonus, v_refundable,
    v_bucket_mismatch, v_ledger_net, v_drift,
    v_minted_today, v_spent_today
  ) returning * into v_snap;

  return to_jsonb(v_snap);
end;
$$;
revoke execute on function public.admin_take_treasury_snapshot() from public, anon;
grant execute on function public.admin_take_treasury_snapshot() to authenticated;

create or replace function public.admin_treasury_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_today_start timestamptz := date_trunc('day', now() at time zone 'utc') at time zone 'utc';
  v_live jsonb;
  v_pools jsonb;
  v_snapshots jsonb;
begin
  if not public.is_caller_admin() then
    raise exception 'forbidden';
  end if;

  select jsonb_build_object(
    'wallet_count', count(*)::integer,
    'total_spendable', coalesce(sum(balance), 0),
    'total_locked', coalesce(sum(locked_balance), 0),
    'earned_balance', coalesce(sum(earned_balance), 0),
    'purchased_balance', coalesce(sum(purchased_balance), 0),
    'bonus_balance', coalesce(sum(bonus_balance), 0),
    'refundable_balance', coalesce(sum(refundable_balance), 0),
    'lifetime_spent', coalesce(sum(lifetime_spent), 0),
    'minted_today', coalesce((select sum(delta) from public.wallet_ledger where delta > 0 and created_at >= v_today_start), 0),
    'spent_today', coalesce((select sum(abs(delta)) from public.wallet_ledger where delta < 0 and created_at >= v_today_start), 0),
    'bucket_sum_mismatch', coalesce(sum(balance), 0) - coalesce(sum(earned_balance + purchased_balance + bonus_balance + refundable_balance), 0),
    'ledger_net_sum', coalesce((select sum(delta) from public.wallet_ledger), 0)
  ) into v_live
  from public.wallets;

  select coalesce(jsonb_agg(jsonb_build_object(
    'code', code,
    'label', label,
    'balance', balance,
    'updated_at', updated_at
  ) order by code), '[]'::jsonb)
    into v_pools
    from public.treasury_accounts;

  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb)
    into v_snapshots
    from (
      select * from public.treasury_snapshots
       order by created_at desc
       limit 10
    ) s;

  return jsonb_build_object(
    'live', v_live,
    'pools', v_pools,
    'snapshots', v_snapshots
  );
end;
$$;
revoke execute on function public.admin_treasury_summary() from public, anon;
grant execute on function public.admin_treasury_summary() to authenticated;

-- Keep service_role access clean
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- VERIFICATION QUERIES (run separately in Supabase SQL Editor after Run)
-- =====================================================================
-- 1) Check bucket sum integrity (bucket_mismatch must be 0):
-- select count(*) as wallets,
--        coalesce(sum(balance), 0) as spendable,
--        coalesce(sum(earned_balance + purchased_balance + bonus_balance + refundable_balance), 0) as buckets_sum,
--        coalesce(sum(balance - (earned_balance + purchased_balance + bonus_balance + refundable_balance)), 0) as bucket_mismatch
-- from public.wallets;
--
-- 2) Confirm internal treasury helpers are REVOKED from authenticated (all FALSE):
-- select has_function_privilege('authenticated', 'public.apply_wallet_debit_internal(uuid,bigint,text,text,text,jsonb)', 'execute') as can_debit,
--        has_function_privilege('authenticated', 'public.record_treasury_flow(text,bigint)', 'execute') as can_treasury;
--
-- 3) Confirm welcome bonus is idempotent (run logged in as user — second call returns awarded:false):
-- select public.claim_welcome_bonus();
