-- =====================================================================
-- PUSHUP LEGENDS — Phase 25: Payment Ledger (UZS / USD / EUR),
-- YADRO Packages, Webhook Idempotency & Provider-Ready Settlement
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER phase23 & phase24.
-- Zero fake payments: clients can NEVER mark orders as paid.
-- Only service_role (verified server webhook) can settle or refund.
-- =====================================================================

-- =====================================================================
-- 1. SERVER-AUTHORITATIVE YADRO PACKAGES CATALOG (minor units!)
--    price_uzs_tiyin: 1 UZS = 100 tiyin (e.g. 15 000 UZS = 1500000)
--    price_usd_cents: 1 USD = 100 cents (e.g. $1.49 = 149)
--    price_eur_cents: 1 EUR = 100 cents (e.g. €1.39 = 139)
-- =====================================================================
create table if not exists public.yadro_packages (
  id text primary key,
  title text not null,
  yadro_amount integer not null check (yadro_amount > 0),
  bonus_yadro integer not null default 0 check (bonus_yadro >= 0),
  price_uzs_tiyin bigint not null check (price_uzs_tiyin > 0),
  price_usd_cents bigint not null check (price_usd_cents > 0),
  price_eur_cents bigint not null check (price_eur_cents > 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.yadro_packages enable row level security;
drop policy if exists "yadro_packages_read_active" on public.yadro_packages;
create policy "yadro_packages_read_active" on public.yadro_packages
  for select to authenticated using (active = true);
revoke all on public.yadro_packages from public, anon, authenticated;
grant select on public.yadro_packages to authenticated;
grant select, insert, update, delete on public.yadro_packages to service_role;

insert into public.yadro_packages (
  id, title, yadro_amount, bonus_yadro,
  price_uzs_tiyin, price_usd_cents, price_eur_cents, active, sort_order
) values
  ('starter_100',  'Boshlang‘ich paket', 100,   0,  1200000,   99,   99, true, 1),
  ('fighter_500',  'Jangchi paketi',     500,  50,  5500000,  449,  399, true, 2),
  ('champion_1200','Chempion paketi',   1200, 180, 12000000,  999,  899, true, 3),
  ('legend_3000',  'Afsona paketi',     3000, 600, 27500000, 2299, 2099, true, 4)
on conflict (id) do nothing;

-- =====================================================================
-- 2. PAYMENT ORDERS (user-facing read-own; RPC/server writes only)
-- =====================================================================
create table if not exists public.payment_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  package_id text not null references public.yadro_packages(id),
  provider text not null check (provider in ('payme', 'click', 'uzum', 'stripe', 'manual_verified')),
  provider_order_id text,
  currency text not null check (currency in ('UZS', 'USD', 'EUR')),
  amount_minor bigint not null check (amount_minor > 0),
  yadro_amount integer not null check (yadro_amount > 0),
  bonus_yadro integer not null default 0 check (bonus_yadro >= 0),
  status text not null default 'pending' check (status in ('pending', 'paid', 'failed', 'cancelled', 'refunded')),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  refunded_at timestamptz
);

create unique index if not exists payment_orders_idempotency_uidx
  on public.payment_orders (user_id, idempotency_key);

create unique index if not exists payment_orders_provider_uidx
  on public.payment_orders (provider, provider_order_id)
  where provider_order_id is not null;

create index if not exists payment_orders_user_created_idx
  on public.payment_orders (user_id, created_at desc);

create index if not exists payment_orders_status_created_idx
  on public.payment_orders (status, created_at desc);

alter table public.payment_orders enable row level security;
drop policy if exists "payment_orders_select_own" on public.payment_orders;
create policy "payment_orders_select_own" on public.payment_orders
  for select to authenticated using (user_id = auth.uid());
revoke all on public.payment_orders from public, anon, authenticated;
grant select on public.payment_orders to authenticated;
grant select, insert, update, delete on public.payment_orders to service_role;

-- =====================================================================
-- 3. IMMUTABLE PAYMENT LEDGER (financial accounting trail, UZS/USD/EUR)
-- =====================================================================
create table if not exists public.payment_ledger (
  id bigserial primary key,
  order_id uuid not null references public.payment_orders(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_type text not null check (entry_type in ('charge', 'refund', 'chargeback', 'fee')),
  provider text not null,
  currency text not null check (currency in ('UZS', 'USD', 'EUR')),
  amount_minor bigint not null,
  provider_txn_id text,
  note text,
  created_at timestamptz not null default now()
);

create unique index if not exists payment_ledger_provider_txn_uidx
  on public.payment_ledger (provider, provider_txn_id, entry_type)
  where provider_txn_id is not null;

create index if not exists payment_ledger_created_idx
  on public.payment_ledger (created_at desc);

alter table public.payment_ledger enable row level security;
drop policy if exists "payment_ledger_select_own" on public.payment_ledger;
create policy "payment_ledger_select_own" on public.payment_ledger
  for select to authenticated using (user_id = auth.uid());
revoke all on public.payment_ledger from public, anon, authenticated;
grant select on public.payment_ledger to authenticated;
grant select, insert, update, delete on public.payment_ledger to service_role;

-- =====================================================================
-- 4. WEBHOOK EVENT INBOX (strict replay protection, server-only)
-- =====================================================================
create table if not exists public.payment_webhook_events (
  id bigserial primary key,
  provider text not null,
  event_id text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  processed boolean not null default false,
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_id)
);

alter table public.payment_webhook_events enable row level security;
revoke all on public.payment_webhook_events from public, anon, authenticated;
grant select, insert, update, delete on public.payment_webhook_events to service_role;

-- =====================================================================
-- 5. PUBLIC READ RPC: ACTIVE YADRO PACKAGES
-- =====================================================================
create or replace function public.get_yadro_packages()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'title', title,
    'yadro_amount', yadro_amount,
    'bonus_yadro', bonus_yadro,
    'price_uzs_tiyin', price_uzs_tiyin,
    'price_usd_cents', price_usd_cents,
    'price_eur_cents', price_eur_cents,
    'active', active,
    'sort_order', sort_order
  ) order by sort_order, id), '[]'::jsonb)
  from public.yadro_packages
  where active = true;
$$;
revoke execute on function public.get_yadro_packages() from public, anon;
grant execute on function public.get_yadro_packages() to authenticated;

-- =====================================================================
-- 6. SERVER-ONLY SETTLEMENT RPC (called strictly by verified webhooks)
--    Credits purchased_balance (+ bonus_balance if bonus_yadro > 0)
--    and writes immutable payment_ledger row. NEVER callable by clients!
-- =====================================================================
create or replace function public.settle_payment_order(
  p_order_id uuid,
  p_provider_txn_id text,
  p_amount_minor bigint,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.payment_orders%rowtype;
  v_awarded_main boolean := false;
begin
  select * into v_order
    from public.payment_orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  -- Idempotency: already paid -> return ok without double-crediting
  if v_order.status = 'paid' then
    return jsonb_build_object('ok', true, 'already_paid', true, 'order_id', v_order.id);
  end if;

  if v_order.status <> 'pending' then
    raise exception 'invalid_order_status';
  end if;

  if upper(coalesce(p_currency, '')) <> v_order.currency or p_amount_minor <> v_order.amount_minor then
    raise exception 'amount_or_currency_mismatch';
  end if;

  insert into public.payment_ledger (
    order_id, user_id, entry_type, provider, currency, amount_minor, provider_txn_id, note
  ) values (
    v_order.id, v_order.user_id, 'charge', v_order.provider, v_order.currency,
    v_order.amount_minor, p_provider_txn_id, 'Verified payment settlement'
  );

  -- Credit purchased_balance via phase24 award_currency(p_user, p_delta, p_reason, p_ref_id)
  v_awarded_main := public.award_currency(
    v_order.user_id,
    v_order.yadro_amount,
    'payment_credit',
    'pay:' || v_order.id::text
  );

  if v_order.bonus_yadro > 0 then
    perform public.award_currency(
      v_order.user_id,
      v_order.bonus_yadro,
      'combo_bonus',
      'pay_bonus:' || v_order.id::text
    );
  end if;

  update public.payment_orders
     set status = 'paid',
         provider_order_id = coalesce(provider_order_id, p_provider_txn_id),
         paid_at = now(),
         updated_at = now()
   where id = v_order.id;

  return jsonb_build_object(
    'ok', true,
    'already_paid', false,
    'order_id', v_order.id,
    'credited', v_awarded_main,
    'yadro_amount', v_order.yadro_amount,
    'bonus_yadro', v_order.bonus_yadro
  );
end;
$$;
revoke execute on function public.settle_payment_order(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.settle_payment_order(uuid, text, bigint, text) to service_role;

-- =====================================================================
-- 7. SERVER-ONLY REFUND RPC (reverses verified payment cleanly)
-- =====================================================================
create or replace function public.refund_payment_order(
  p_order_id uuid,
  p_provider_txn_id text,
  p_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.payment_orders%rowtype;
  v_wallet public.wallets%rowtype;
  v_debit_amt bigint;
begin
  select * into v_order
    from public.payment_orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'order_not_found';
  end if;

  if v_order.status = 'refunded' then
    return jsonb_build_object('ok', true, 'already_refunded', true, 'order_id', v_order.id);
  end if;

  if v_order.status <> 'paid' then
    raise exception 'order_not_paid';
  end if;

  insert into public.payment_ledger (
    order_id, user_id, entry_type, provider, currency, amount_minor, provider_txn_id, note
  ) values (
    v_order.id, v_order.user_id, 'refund', v_order.provider, v_order.currency,
    -v_order.amount_minor, p_provider_txn_id, left(coalesce(p_note, 'Refund'), 200)
  );

  -- Reclaim up to available balance without forcing negative wallets
  select * into v_wallet from public.wallets where user_id = v_order.user_id for update;
  v_debit_amt := least(coalesce(v_wallet.balance, 0), v_order.yadro_amount + v_order.bonus_yadro);
  if v_debit_amt > 0 then
    perform public.apply_wallet_debit_internal(
      v_order.user_id,
      v_debit_amt,
      'payment_refund',
      'refund:' || v_order.id::text,
      left(coalesce(p_note, 'Payment refund'), 200),
      jsonb_build_object('order_id', v_order.id)
    );
  end if;

  update public.payment_orders
     set status = 'refunded',
         refunded_at = now(),
         updated_at = now()
   where id = v_order.id;

  return jsonb_build_object('ok', true, 'order_id', v_order.id, 'reclaimed_yadro', v_debit_amt);
end;
$$;
revoke execute on function public.refund_payment_order(uuid, text, text) from public, anon, authenticated;
grant execute on function public.refund_payment_order(uuid, text, text) to service_role;

-- =====================================================================
-- 8. OWNER-LOCKED ADMIN PAYMENTS SUMMARY & PACKAGE EDITOR
-- =====================================================================
create or replace function public.admin_payments_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_revenue jsonb;
  v_orders jsonb;
  v_packages jsonb;
  v_counts jsonb;
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;

  select jsonb_build_object(
    'uzs_minor', coalesce(sum(case when currency = 'UZS' then amount_minor else 0 end), 0),
    'usd_minor', coalesce(sum(case when currency = 'USD' then amount_minor else 0 end), 0),
    'eur_minor', coalesce(sum(case when currency = 'EUR' then amount_minor else 0 end), 0)
  ) into v_revenue
  from public.payment_ledger
  where entry_type in ('charge', 'refund', 'chargeback');

  select jsonb_build_object(
    'total', count(*)::integer,
    'paid', count(*) filter (where status = 'paid')::integer,
    'pending', count(*) filter (where status = 'pending')::integer,
    'refunded', count(*) filter (where status = 'refunded')::integer,
    'failed', count(*) filter (where status = 'failed')::integer
  ) into v_counts
  from public.payment_orders;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'title', title,
    'yadro_amount', yadro_amount,
    'bonus_yadro', bonus_yadro,
    'price_uzs_tiyin', price_uzs_tiyin,
    'price_usd_cents', price_usd_cents,
    'price_eur_cents', price_eur_cents,
    'active', active,
    'sort_order', sort_order
  ) order by sort_order, id), '[]'::jsonb)
  into v_packages
  from public.yadro_packages;

  select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb)
  into v_orders
  from (
    select id, user_id, package_id, provider, currency, amount_minor,
           yadro_amount, bonus_yadro, status, created_at, paid_at
      from public.payment_orders
     order by created_at desc
     limit 25
  ) o;

  return jsonb_build_object(
    'revenue', v_revenue,
    'counts', v_counts,
    'packages', v_packages,
    'orders', v_orders
  );
end;
$$;
revoke execute on function public.admin_payments_summary() from public, anon;
grant execute on function public.admin_payments_summary() to authenticated;

create or replace function public.admin_toggle_yadro_package(p_id text, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'not_admin';
  end if;
  update public.yadro_packages
     set active = coalesce(p_active, true),
         updated_at = now()
   where id = p_id;
  if not found then
    raise exception 'package_not_found';
  end if;
  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'toggle_yadro_package', format('%s active=%s', p_id, p_active));
  return jsonb_build_object('ok', true, 'id', p_id, 'active', p_active);
end;
$$;
revoke execute on function public.admin_toggle_yadro_package(text, boolean) from public, anon;
grant execute on function public.admin_toggle_yadro_package(text, boolean) to authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- =====================================================================
-- VERIFICATION QUERIES (run separately in Supabase SQL Editor after Run)
-- =====================================================================
-- 1) Confirm packages exist:
-- select id, title, yadro_amount, bonus_yadro, price_uzs_tiyin, price_usd_cents, price_eur_cents, active from public.yadro_packages order by sort_order;
--
-- 2) Confirm client CANNOT settle or refund orders directly (both MUST be FALSE):
-- select has_function_privilege('authenticated', 'public.settle_payment_order(uuid,text,bigint,text)', 'execute') as can_settle,
--        has_function_privilege('authenticated', 'public.refund_payment_order(uuid,text,text)', 'execute') as can_refund;
--
-- 3) Confirm client CANNOT insert/update payment_orders or payment_ledger (all FALSE):
-- select table_name,
--        has_table_privilege('authenticated', 'public.' || table_name, 'insert') as can_ins,
--        has_table_privilege('authenticated', 'public.' || table_name, 'update') as can_upd
-- from (values ('yadro_packages'),('payment_orders'),('payment_ledger'),('payment_webhook_events')) t(table_name);
