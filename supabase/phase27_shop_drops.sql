-- =====================================================================
-- PUSHUP LEGENDS — Phase 27: Real Money Multi-Category Shop +
-- Rarity Drop System (D / C / B / A / S / SS) + CSPRNG Server Fairness
--
-- IMPORTANT: DO NOT RUN AUTOMATICALLY ON PRODUCTION.
-- Review carefully and run in Supabase SQL Editor AFTER phase26_game_sync.sql.
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Zero existing balances, users, items, or orders are deleted.
-- =====================================================================

create extension if not exists pgcrypto;

-- =====================================================================
-- 1. EXTEND public.wallets & public.profiles SAFELY
-- =====================================================================
alter table public.wallets
  add column if not exists coins_balance bigint not null default 0;

alter table public.wallets drop constraint if exists wallets_coins_nonneg;
alter table public.wallets
  add constraint wallets_coins_nonneg check (coins_balance >= 0);

alter table public.profiles
  add column if not exists vip_until timestamptz;

-- Extend wallet_ledger reason check (preserving all phase24 reasons)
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
      'payment_credit', 'payment_refund',
      'drop_open', 'drop_reward',
      'vip_purchase', 'bundle_purchase', 'product_purchase'
    )
  );

-- Extend treasury classification (exact phase24 signature)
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
      when p_reason in ('shop', 'purchase', 'battle_pass_premium', 'drop_open', 'vip_purchase', 'bundle_purchase', 'product_purchase') then 'sales_sink'
      when p_reason in ('duel_stake', 'duel_refund') then 'escrow_pool'
      when p_reason in ('payment_credit', 'payment_refund') then 'refund_pool'
      else 'reward_pool'
    end;
$$;
revoke execute on function public.classify_yadro_reason(text) from public, anon, authenticated;

-- Internal atomic coins helper (never callable by clients)
create or replace function public.adjust_coins_internal(
  p_user_id uuid,
  p_delta bigint
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cur bigint;
  v_next bigint;
begin
  if p_delta is null or p_delta = 0 then
    select coalesce(coins_balance, 0) into v_cur from public.wallets where user_id = p_user_id;
    return coalesce(v_cur, 0);
  end if;

  insert into public.wallets (user_id, updated_at)
  values (p_user_id, now())
  on conflict (user_id) do nothing;

  select coins_balance into v_cur from public.wallets where user_id = p_user_id for update;
  v_next := coalesce(v_cur, 0) + p_delta;
  if v_next < 0 then
    raise exception 'insufficient_coins';
  end if;

  update public.wallets
     set coins_balance = v_next,
         updated_at = now()
   where user_id = p_user_id;

  return v_next;
end;
$$;
revoke execute on function public.adjust_coins_internal(uuid, bigint) from public, anon, authenticated;

-- =====================================================================
-- 2. MULTI-CATEGORY SHOP PRODUCTS (REAL MONEY + VIRTUAL)
-- =====================================================================
create table if not exists public.shop_products (
  id text primary key,
  category text not null check (category in (
    'coins',
    'premium_currency',
    'skins',
    'cores',
    'special_items',
    'bundles',
    'vip_premium'
  )),
  title text not null,
  description text not null default '',
  image_url text,
  price_uzs_tiyin bigint not null default 0 check (price_uzs_tiyin >= 0),
  price_usd_cents bigint not null default 0 check (price_usd_cents >= 0),
  price_eur_cents bigint not null default 0 check (price_eur_cents >= 0),
  yadro_price integer check (yadro_price is null or yadro_price >= 0),
  coins_price integer check (coins_price is null or coins_price >= 0),
  discount_percent integer not null default 0 check (discount_percent between 0 and 90),
  rewards jsonb not null default '{}'::jsonb,
  max_per_user integer,
  available_from timestamptz,
  available_until timestamptz,
  active boolean not null default true,
  sort_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shop_products enable row level security;
drop policy if exists "shop_products_select_active" on public.shop_products;
create policy "shop_products_select_active" on public.shop_products
  for select to authenticated using (active = true);
revoke all on public.shop_products from public, anon, authenticated;
grant select on public.shop_products to authenticated;
grant select, insert, update, delete on public.shop_products to service_role;

-- Seed all 7 categories (idempotent)
insert into public.shop_products
  (id, category, title, description, price_uzs_tiyin, price_usd_cents, price_eur_cents, yadro_price, coins_price, discount_percent, rewards, sort_order)
values
  ('coins_1000', 'coins', '1 000 Tanga', 'Sanduq ochish va oddiy buyumlar uchun boshlang‘ich tanga paketi.', 900000, 79, 69, 40, null, 0, '{"coins":1000}'::jsonb, 10),
  ('coins_5500', 'coins', '5 500 Tanga', 'O‘yinchilar orasida eng mashhur tanga to‘plami (+500 bonus).', 3900000, 329, 299, 180, null, 10, '{"coins":5500}'::jsonb, 11),
  ('yadro_150', 'premium_currency', '150 YADRO', 'Do‘kon, skinlar va Elita sanduqlar uchun premium valyuta.', 1500000, 129, 119, null, null, 0, '{"yadro":150,"bonus_yadro":15}'::jsonb, 20),
  ('yadro_700', 'premium_currency', '700 YADRO', 'Chempionlar tanlovi: +100 bonus YADRO bilan.', 6200000, 499, 449, null, null, 12, '{"yadro":700,"bonus_yadro":100}'::jsonb, 21),
  ('direct_skin_phoenix', 'skins', 'Olov Qanot Skin', 'To‘g‘ridan-to‘g‘ri xarid: drop kutmasdan kafolatlangan olovli skelet skini.', 2900000, 249, 229, 280, null, 15, '{"skin_id":22}'::jsonb, 30),
  ('direct_skin_titan', 'skins', 'Titan Zirh Skin', 'To‘g‘ridan-to‘g‘ri xarid: og‘ir po‘lat va yaltiroq ko‘k energiya chiziqlari.', 4900000, 399, 369, 420, null, 0, '{"skin_id":35}'::jsonb, 31),
  ('core_ember_pack', 'cores', 'Olovli Yadro To‘plami', 'Kuchaytirilgan 3 ta maxsus Yadro artefakti va +250 YADRO.', 3500000, 299, 269, null, null, 10, '{"yadro":250,"collectible":"core_ember_x3"}'::jsonb, 40),
  ('core_astral_single', 'cores', 'Astral Yadro', 'Noyob kolleksiya yadrosi — profil va inventarda saqlanadi.', 1900000, 159, 149, 160, null, 0, '{"collectible":"core_astral"}'::jsonb, 41),
  ('item_xp_scroll', 'special_items', 'XP Tezlashtirgich (+500 XP)', 'Darajangizni darhol ko‘tarish uchun bir martalik XP paketi.', 1200000, 99, 89, 95, 1200, 0, '{"xp":500}'::jsonb, 50),
  ('item_mythic_aura', 'special_items', 'Qizil Chaqqon Aura', 'Maxsus vizual effekt kolleksiya buyumi.', 2400000, 199, 179, 220, null, 20, '{"collectible":"effect_crimson_aura"}'::jsonb, 51),
  ('bundle_starter', 'bundles', 'Jangchi Start Paketi', '500 YADRO + 2 500 Tanga + 400 XP + maxsus kolleksiya belgisi.', 5900000, 499, 449, null, null, 25, '{"yadro":500,"bonus_yadro":75,"coins":2500,"xp":400,"collectible":"badge_starter_elite"}'::jsonb, 60),
  ('vip_30_days', 'vip_premium', 'VIP Maqom (30 kun)', 'VIP nishoni, ustuvor eventlar, har kuni bonus YADRO va +1 000 Tanga.', 4500000, 399, 349, null, null, 15, '{"vip_days":30,"coins":1000,"yadro":150}'::jsonb, 70)
on conflict (id) do nothing;

-- =====================================================================
-- 3. EXTEND payment_orders & payment_webhook_events (NO DUPLICATE TABLE)
-- =====================================================================
alter table public.payment_orders
  alter column package_id drop not null;

-- Allow non-YADRO products (coins, skins, cores, special items, XP) with yadro_amount = 0
alter table public.payment_orders drop constraint if exists payment_orders_yadro_amount_check;
alter table public.payment_orders
  add constraint payment_orders_yadro_amount_check check (yadro_amount >= 0);

alter table public.payment_orders
  add column if not exists product_id text,
  add column if not exists product_category text,
  add column if not exists is_sandbox boolean not null default true,
  add column if not exists checkout_url text,
  add column if not exists failure_reason text,
  add column if not exists expires_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'payment_orders_product_id_fkey'
  ) then
    alter table public.payment_orders
      add constraint payment_orders_product_id_fkey
      foreign key (product_id) references public.shop_products(id) on delete set null;
  end if;
end $$;

alter table public.payment_webhook_events
  add column if not exists order_id uuid references public.payment_orders(id) on delete set null,
  add column if not exists signature_valid boolean;

-- Read-only alias view for payment_transactions (uses invoker RLS)
create or replace view public.payment_transactions
with (security_invoker = true)
as
select
  id,
  user_id,
  package_id,
  product_id,
  product_category,
  provider,
  provider_order_id,
  currency,
  amount_minor,
  yadro_amount,
  bonus_yadro,
  status,
  is_sandbox,
  failure_reason,
  created_at,
  paid_at,
  updated_at
from public.payment_orders;
revoke all on public.payment_transactions from public, anon;
grant select on public.payment_transactions to authenticated;

-- =====================================================================
-- 4. DROP SYSTEM TABLES (D / C / B / A / S / SS)
-- =====================================================================
create table if not exists public.drop_configs (
  id text primary key,
  slug text unique not null,
  name text not null,
  description text not null default '',
  image_key text not null default 'common',
  image_url text,
  cost_yadro integer check (cost_yadro is null or cost_yadro >= 0),
  cost_coins integer check (cost_coins is null or cost_coins >= 0),
  price_uzs_tiyin bigint check (price_uzs_tiyin is null or price_uzs_tiyin >= 0),
  price_usd_cents bigint check (price_usd_cents is null or price_usd_cents >= 0),
  price_eur_cents bigint check (price_eur_cents is null or price_eur_cents >= 0),
  rarity_weights jsonb not null default '{"D":45,"C":30,"B":15,"A":7,"S":2.5,"SS":0.5}'::jsonb,
  is_event boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  sort_order integer not null default 10,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.drop_configs enable row level security;
drop policy if exists "drop_configs_select_active" on public.drop_configs;
create policy "drop_configs_select_active" on public.drop_configs
  for select to authenticated using (active = true);
revoke all on public.drop_configs from public, anon, authenticated;
grant select on public.drop_configs to authenticated;
grant select, insert, update, delete on public.drop_configs to service_role;

create table if not exists public.drop_rewards (
  id bigserial primary key,
  drop_id text not null references public.drop_configs(id) on delete cascade,
  rarity text not null check (rarity in ('D', 'C', 'B', 'A', 'S', 'SS')),
  reward_type text not null check (reward_type in (
    'skin', 'core', 'xp', 'coins', 'yadro', 'effect', 'item', 'collectible'
  )),
  name text not null,
  description text not null default '',
  image_url text,
  amount integer not null default 1 check (amount >= 0),
  shop_item_id integer references public.shop_items(id) on delete set null,
  weight integer not null default 100 check (weight > 0),
  is_limited boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists drop_rewards_drop_rarity_idx
  on public.drop_rewards (drop_id, rarity) where active = true;

alter table public.drop_rewards enable row level security;
drop policy if exists "drop_rewards_select_active" on public.drop_rewards;
create policy "drop_rewards_select_active" on public.drop_rewards
  for select to authenticated using (active = true);
revoke all on public.drop_rewards from public, anon, authenticated;
grant select on public.drop_rewards to authenticated;
grant select, insert, update, delete on public.drop_rewards to service_role;

create table if not exists public.drop_history (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  drop_id text not null references public.drop_configs(id) on delete restrict,
  reward_id bigint references public.drop_rewards(id) on delete set null,
  rarity text not null check (rarity in ('D', 'C', 'B', 'A', 'S', 'SS')),
  reward_type text not null,
  reward_name text not null,
  reward_amount integer not null default 1,
  shop_item_id integer,
  cost_currency text not null check (cost_currency in ('yadro', 'coins', 'free_event')),
  cost_amount integer not null default 0,
  idempotency_key text,
  rng_proof jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index if not exists drop_history_user_idem_uidx
  on public.drop_history (user_id, idempotency_key)
  where idempotency_key is not null;

create index if not exists drop_history_user_created_idx
  on public.drop_history (user_id, created_at desc);

alter table public.drop_history enable row level security;
drop policy if exists "drop_history_select_own" on public.drop_history;
create policy "drop_history_select_own" on public.drop_history
  for select to authenticated using (user_id = auth.uid());
revoke all on public.drop_history from public, anon, authenticated;
grant select on public.drop_history to authenticated;
grant select, insert, update, delete on public.drop_history to service_role;

create table if not exists public.user_drop_inventory (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reward_id bigint references public.drop_rewards(id) on delete set null,
  item_key text not null,
  rarity text not null check (rarity in ('D', 'C', 'B', 'A', 'S', 'SS')),
  reward_type text not null,
  name text not null,
  description text not null default '',
  image_url text,
  quantity integer not null default 1 check (quantity > 0),
  metadata jsonb not null default '{}'::jsonb,
  acquired_at timestamptz not null default now(),
  unique (user_id, item_key)
);

alter table public.user_drop_inventory enable row level security;
drop policy if exists "user_drop_inventory_select_own" on public.user_drop_inventory;
create policy "user_drop_inventory_select_own" on public.user_drop_inventory
  for select to authenticated using (user_id = auth.uid());
revoke all on public.user_drop_inventory from public, anon, authenticated;
grant select on public.user_drop_inventory to authenticated;
grant select, insert, update, delete on public.user_drop_inventory to service_role;

-- Seed 3 chests (idempotent)
insert into public.drop_configs
  (id, slug, name, description, image_key, cost_yadro, cost_coins, rarity_weights, is_event, starts_at, ends_at, sort_order)
values
  (
    'chest_common', 'oddiy-sanduq', 'Oddiy Sanduq',
    'Tangalar, XP, kichik Yadro va A-darajagacha bo‘lgan buyumlar uchun kundalik sanduq.',
    'common', 50, 500,
    '{"D":48,"C":30,"B":14,"A":6,"S":1.8,"SS":0.2}'::jsonb,
    false, null, null, 1
  ),
  (
    'chest_elite', 'elita-sanduq', 'Elita Sanduq',
    'Kuchaytirilgan ehtimollik: B–S darajali skinlar, yadrolar va maxsus effektlar.',
    'elite', 150, null,
    '{"D":20,"C":28,"B":26,"A":16,"S":8,"SS":2}'::jsonb,
    false, null, null, 2
  ),
  (
    'chest_mythic_event', 'afsonaviy-event', 'Afsonaviy Event Sanduq',
    'Cheklangan vaqtli tadbir sandug‘i! S va SS Mythic kolleksiya mukofotlarining eng yuqori imkoniyati.',
    'mythic', 320, null,
    '{"D":0,"C":18,"B":30,"A":28,"S":18,"SS":6}'::jsonb,
    true, now() - interval '1 day', now() + interval '30 days', 3
  )
on conflict (id) do nothing;

-- Seed reward pools only when empty for each chest (safe on re-run)
do $$
begin
  if not exists (select 1 from public.drop_rewards where drop_id = 'chest_common') then
    insert into public.drop_rewards (drop_id, rarity, reward_type, name, description, amount, weight, is_limited) values
      ('chest_common', 'D', 'coins', '150 Tanga', 'Kundalik mashg‘ulot tangalari.', 150, 120, false),
      ('chest_common', 'D', 'xp', '80 XP', 'Tezkor tajriba bonusi.', 80, 100, false),
      ('chest_common', 'C', 'coins', '400 Tanga', 'Kengaytirilgan tanga mukofoti.', 400, 100, false),
      ('chest_common', 'C', 'yadro', '25 YADRO', 'Kichik YADRO qutisi.', 25, 90, false),
      ('chest_common', 'B', 'yadro', '75 YADRO', 'Noyob YADRO zaxirasi.', 75, 80, false),
      ('chest_common', 'B', 'core', 'Bronza Yadro', 'Boshlang‘ich kolleksiya yadrosi.', 1, 60, false),
      ('chest_common', 'A', 'effect', 'Olov Uchquni Effekti', 'Epik profil uchqun effekti.', 1, 70, false),
      ('chest_common', 'A', 'yadro', '180 YADRO', 'Epik YADRO mukofoti.', 180, 60, false),
      ('chest_common', 'S', 'collectible', 'Oltin Qilich Nishoni', 'Afsonaviy kolleksiya belgisi.', 1, 50, true),
      ('chest_common', 'SS', 'core', 'Primordial Mythic Yadro', 'Eng kam uchraydigan afsonaviy yadro!', 1, 20, true);
  end if;

  if not exists (select 1 from public.drop_rewards where drop_id = 'chest_elite') then
    insert into public.drop_rewards (drop_id, rarity, reward_type, name, description, amount, weight, is_limited) values
      ('chest_elite', 'D', 'coins', '350 Tanga', 'Elita tanga qoldig‘i.', 350, 100, false),
      ('chest_elite', 'C', 'yadro', '60 YADRO', 'Elita YADRO bonusi.', 60, 100, false),
      ('chest_elite', 'C', 'xp', '220 XP', 'Kuchli XP zaryadi.', 220, 80, false),
      ('chest_elite', 'B', 'yadro', '160 YADRO', 'Sifatli YADRO to‘plami.', 160, 90, false),
      ('chest_elite', 'B', 'core', 'Kobalt Yadro', 'Elektr energiyali kolleksiya yadrosi.', 1, 70, false),
      ('chest_elite', 'A', 'effect', 'Plazma To‘lqini Effekti', 'Kuchli anime chaqmoq effekti.', 1, 80, false),
      ('chest_elite', 'A', 'yadro', '320 YADRO', 'Katta YADRO yutug‘i.', 320, 70, false),
      ('chest_elite', 'S', 'item', 'Afsonaviy Zirh Fragmenti', 'S-darajali noyob inventar buyumi.', 1, 60, true),
      ('chest_elite', 'S', 'yadro', '700 YADRO', 'Afsonaviy YADRO xazinasi!', 700, 40, false),
      ('chest_elite', 'SS', 'collectible', 'Titan Soya Relikiyasi', 'SS Mythic cheklangan kolleksiya!', 1, 30, true);
  end if;

  if not exists (select 1 from public.drop_rewards where drop_id = 'chest_mythic_event') then
    insert into public.drop_rewards (drop_id, rarity, reward_type, name, description, amount, weight, is_limited) values
      ('chest_mythic_event', 'C', 'coins', '900 Tanga', 'Event tanga paketi.', 900, 100, false),
      ('chest_mythic_event', 'B', 'yadro', '240 YADRO', 'Event YADRO zaxirasi.', 240, 100, false),
      ('chest_mythic_event', 'B', 'xp', '450 XP', 'Tezlashtirilgan event tajribasi.', 450, 70, false),
      ('chest_mythic_event', 'A', 'core', 'Qizil Chaqqon Yadro', 'Cheklangan event yadrosi.', 1, 85, true),
      ('chest_mythic_event', 'A', 'effect', 'Astral Olov Halqasi', 'Epik anime energiya halqasi.', 1, 75, true),
      ('chest_mythic_event', 'S', 'collectible', 'Imperator Toji', 'S-darajali cheklangan event nishoni.', 1, 65, true),
      ('chest_mythic_event', 'S', 'yadro', '1 200 YADRO', 'Event jackpot YADRO!', 1200, 45, false),
      ('chest_mythic_event', 'SS', 'collectible', 'Mythic Feniks Yadrosi', 'Eng noyob SS cheklangan relikiya!', 1, 35, true),
      ('chest_mythic_event', 'SS', 'yadro', '2 500 YADRO', 'SS Mythic super xazina!', 2500, 20, true);
  end if;
end $$;

-- =====================================================================
-- 5. CATALOG & ORDER CREATION RPCS (SERVER-AUTHORITATIVE)
-- =====================================================================
create or replace function public.get_shop_products(p_category text default null)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id,
    'category', category,
    'title', title,
    'description', description,
    'image_url', image_url,
    'price_uzs_tiyin', price_uzs_tiyin,
    'price_usd_cents', price_usd_cents,
    'price_eur_cents', price_eur_cents,
    'yadro_price', yadro_price,
    'coins_price', coins_price,
    'discount_percent', discount_percent,
    'rewards', rewards,
    'max_per_user', max_per_user,
    'available_from', available_from,
    'available_until', available_until,
    'active', active,
    'sort_order', sort_order
  ) order by sort_order, id), '[]'::jsonb)
  from public.shop_products
  where active = true
    and (p_category is null or p_category = 'all' or category = p_category)
    and (available_from is null or available_from <= now())
    and (available_until is null or available_until > now());
$$;
revoke execute on function public.get_shop_products(text) from public, anon;
grant execute on function public.get_shop_products(text) to authenticated;

-- Create strictly PENDING order (client NEVER supplies price or marks paid)
create or replace function public.create_payment_order(
  p_product_id text,
  p_provider text,
  p_currency text,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prod public.shop_products%rowtype;
  v_existing public.payment_orders%rowtype;
  v_base_minor bigint;
  v_final_minor bigint;
  v_yadro integer;
  v_bonus integer;
  v_order_id uuid;
  v_cur text := upper(coalesce(p_currency, 'UZS'));
  v_prov text := lower(coalesce(p_provider, 'payme'));
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if v_cur not in ('UZS', 'USD', 'EUR') then
    raise exception 'unsupported_currency';
  end if;
  if v_prov not in ('payme', 'click', 'uzum', 'stripe') then
    raise exception 'unsupported_provider';
  end if;
  if p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_idempotency_key';
  end if;

  select * into v_existing
    from public.payment_orders
   where user_id = v_uid and idempotency_key = trim(p_idempotency_key)
   limit 1;
  if found then
    return jsonb_build_object(
      'order_id', v_existing.id,
      'status', v_existing.status,
      'provider', v_existing.provider,
      'currency', v_existing.currency,
      'amount_minor', v_existing.amount_minor,
      'product_id', v_existing.product_id,
      'is_sandbox', v_existing.is_sandbox,
      'checkout_url', v_existing.checkout_url,
      'idempotent_replay', true
    );
  end if;

  select * into v_prod
    from public.shop_products
   where id = p_product_id and active = true;
  if not found then
    raise exception 'product_not_found';
  end if;
  if (v_prod.available_from is not null and v_prod.available_from > now())
     or (v_prod.available_until is not null and v_prod.available_until <= now()) then
    raise exception 'product_unavailable';
  end if;

  v_base_minor := case v_cur
    when 'UZS' then v_prod.price_uzs_tiyin
    when 'USD' then v_prod.price_usd_cents
    else v_prod.price_eur_cents
  end;
  if v_base_minor <= 0 then
    raise exception 'not_purchasable_with_money';
  end if;

  v_final_minor := greatest(1, floor((v_base_minor::numeric * (100 - coalesce(v_prod.discount_percent, 0))) / 100)::bigint);
  v_yadro := coalesce((v_prod.rewards->>'yadro')::integer, 0);
  v_bonus := coalesce((v_prod.rewards->>'bonus_yadro')::integer, 0);

  insert into public.payment_orders (
    user_id, package_id, product_id, product_category, provider, currency,
    amount_minor, yadro_amount, bonus_yadro, status, idempotency_key, is_sandbox,
    checkout_url, expires_at
  ) values (
    v_uid, null, v_prod.id, v_prod.category, v_prov, v_cur,
    v_final_minor, v_yadro, v_bonus, 'pending', trim(p_idempotency_key), true,
    null, now() + interval '30 minutes'
  ) returning id into v_order_id;

  return jsonb_build_object(
    'order_id', v_order_id,
    'status', 'pending',
    'provider', v_prov,
    'currency', v_cur,
    'amount_minor', v_final_minor,
    'product_id', v_prod.id,
    'is_sandbox', true,
    'checkout_url', null,
    'idempotent_replay', false
  );
end;
$$;
revoke execute on function public.create_payment_order(text, text, text, text) from public, anon;
grant execute on function public.create_payment_order(text, text, text, text) to authenticated;

-- Server-only: mark failed/cancelled order cleanly
create or replace function public.fail_payment_order(
  p_order_id uuid,
  p_reason text default 'provider_failed'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.payment_orders%rowtype;
begin
  select * into v_order from public.payment_orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
  if v_order.status = 'failed' or v_order.status = 'cancelled' then
    return jsonb_build_object('ok', true, 'already_closed', true, 'status', v_order.status);
  end if;
  if v_order.status <> 'pending' then
    raise exception 'invalid_order_status';
  end if;

  update public.payment_orders
     set status = 'failed',
         failure_reason = left(coalesce(p_reason, 'provider_failed'), 240),
         updated_at = now()
   where id = v_order.id;

  return jsonb_build_object('ok', true, 'order_id', v_order.id, 'status', 'failed');
end;
$$;
revoke execute on function public.fail_payment_order(uuid, text) from public, anon, authenticated;
grant execute on function public.fail_payment_order(uuid, text) to service_role;

-- Upgraded server-only settle_payment_order (handles BOTH yadro_packages & shop_products)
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
  v_prod public.shop_products%rowtype;
  v_awarded_main boolean := false;
  v_coins integer := 0;
  v_xp integer := 0;
  v_vip_days integer := 0;
  v_skin_id integer := 0;
  v_collectible text;
begin
  select * into v_order from public.payment_orders where id = p_order_id for update;
  if not found then raise exception 'order_not_found'; end if;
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

  if v_order.yadro_amount > 0 then
    v_awarded_main := public.award_currency(
      v_order.user_id,
      v_order.yadro_amount,
      'payment_credit',
      'pay:' || v_order.id::text
    );
  end if;

  if v_order.bonus_yadro > 0 then
    perform public.award_currency(
      v_order.user_id,
      v_order.bonus_yadro,
      'combo_bonus',
      'pay_bonus:' || v_order.id::text
    );
  end if;

  if v_order.product_id is not null then
    select * into v_prod from public.shop_products where id = v_order.product_id;
    if found then
      v_coins := coalesce((v_prod.rewards->>'coins')::integer, 0);
      v_xp := coalesce((v_prod.rewards->>'xp')::integer, 0);
      v_vip_days := coalesce((v_prod.rewards->>'vip_days')::integer, 0);
      v_skin_id := coalesce((v_prod.rewards->>'skin_id')::integer, 0);
      v_collectible := v_prod.rewards->>'collectible';

      if v_coins > 0 then
        perform public.adjust_coins_internal(v_order.user_id, v_coins);
      end if;
      if v_xp > 0 then
        update public.profiles set xp = xp + v_xp where id = v_order.user_id;
      end if;
      if v_vip_days > 0 then
        update public.profiles
           set vip_until = greatest(coalesce(vip_until, now()), now()) + make_interval(days => v_vip_days)
         where id = v_order.user_id;
      end if;
      if v_skin_id > 0 then
        insert into public.user_items (user_id, item_id)
        values (v_order.user_id, v_skin_id)
        on conflict (user_id, item_id) do nothing;
      end if;
      if v_collectible is not null and length(v_collectible) > 0 then
        insert into public.user_drop_inventory (
          user_id, item_key, rarity, reward_type, name, description, quantity
        ) values (
          v_order.user_id, v_collectible, 'S', 'collectible', v_prod.title, v_prod.description, 1
        )
        on conflict (user_id, item_key) do update
          set quantity = public.user_drop_inventory.quantity + 1;
      end if;
    end if;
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
    'credited_yadro', v_order.yadro_amount + v_order.bonus_yadro,
    'credited_coins', v_coins,
    'credited_xp', v_xp,
    'vip_days', v_vip_days,
    'main_awarded', v_awarded_main
  );
end;
$$;
revoke execute on function public.settle_payment_order(uuid, text, bigint, text) from public, anon, authenticated;
grant execute on function public.settle_payment_order(uuid, text, bigint, text) to service_role;

-- =====================================================================
-- 6. DROP SYSTEM RPCS (CSPRNG + TRANSPARENT ODDS + IDEMPOTENT OPEN)
-- =====================================================================
create or replace function public.get_drop_catalog()
returns jsonb
language sql
security definer
set search_path = public
as $$
  with active_drops as (
    select *
    from public.drop_configs
    where active = true
      and (starts_at is null or starts_at <= now())
      and (ends_at is null or ends_at > now())
    order by sort_order, id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'slug', d.slug,
    'name', d.name,
    'description', d.description,
    'image_key', d.image_key,
    'image_url', d.image_url,
    'cost_yadro', d.cost_yadro,
    'cost_coins', d.cost_coins,
    'rarity_weights', d.rarity_weights,
    'is_event', d.is_event,
    'starts_at', d.starts_at,
    'ends_at', d.ends_at,
    'active', d.active,
    'sort_order', d.sort_order,
    'rewards', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'drop_id', r.drop_id,
        'rarity', r.rarity,
        'reward_type', r.reward_type,
        'name', r.name,
        'description', r.description,
        'image_url', r.image_url,
        'amount', r.amount,
        'shop_item_id', r.shop_item_id,
        'weight', r.weight,
        'is_limited', r.is_limited,
        'active', r.active
      ) order by
        case r.rarity when 'SS' then 1 when 'S' then 2 when 'A' then 3 when 'B' then 4 when 'C' then 5 else 6 end,
        r.id
      )
      from public.drop_rewards r
      where r.drop_id = d.id and r.active = true
    ), '[]'::jsonb)
  )), '[]'::jsonb)
  from active_drops d;
$$;
revoke execute on function public.get_drop_catalog() from public, anon;
grant execute on function public.get_drop_catalog() to authenticated;

create or replace function public.open_drop(
  p_drop_id text,
  p_pay_with text default 'yadro',
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_drop public.drop_configs%rowtype;
  v_existing public.drop_history%rowtype;
  v_pay text := lower(coalesce(p_pay_with, 'yadro'));
  v_cost integer := 0;
  v_tiers text[] := array['D', 'C', 'B', 'A', 'S', 'SS'];
  v_tier text;
  v_w numeric;
  v_avail_tiers text[] := array[]::text[];
  v_avail_weights numeric[] := array[]::numeric[];
  v_total_w numeric := 0;
  v_rand_u64 bigint;
  v_roll numeric;
  v_acc numeric := 0;
  v_chosen_rarity text;
  v_total_rw bigint := 0;
  v_rw_roll bigint;
  v_rw_acc bigint := 0;
  v_reward public.drop_rewards%rowtype;
  v_r record;
  v_proof jsonb;
  v_hist_id bigint;
  v_new_balance bigint;
  v_new_coins bigint;
  v_key text := nullif(trim(coalesce(p_idempotency_key, '')), '');
  v_item_key text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  if v_key is not null then
    select * into v_existing
      from public.drop_history
     where user_id = v_uid and idempotency_key = v_key
     limit 1;
    if found then
      return jsonb_build_object(
        'ok', true,
        'idempotent_replay', true,
        'history_id', v_existing.id,
        'rarity', v_existing.rarity,
        'reward_type', v_existing.reward_type,
        'reward_name', v_existing.reward_name,
        'reward_amount', v_existing.reward_amount,
        'shop_item_id', v_existing.shop_item_id,
        'rng_proof', v_existing.rng_proof
      );
    end if;
  end if;

  select * into v_drop from public.drop_configs where id = p_drop_id and active = true;
  if not found then raise exception 'drop_not_found'; end if;
  if (v_drop.starts_at is not null and v_drop.starts_at > now())
     or (v_drop.ends_at is not null and v_drop.ends_at <= now()) then
    raise exception 'drop_unavailable';
  end if;

  -- Build only populated rarity tiers with weight > 0
  foreach v_tier in array v_tiers loop
    v_w := coalesce((v_drop.rarity_weights->>v_tier)::numeric, 0);
    if v_w > 0 and exists (
      select 1 from public.drop_rewards
       where drop_id = v_drop.id and rarity = v_tier and active = true
    ) then
      v_avail_tiers := array_append(v_avail_tiers, v_tier);
      v_avail_weights := array_append(v_avail_weights, v_w);
      v_total_w := v_total_w + v_w;
    end if;
  end loop;

  if array_length(v_avail_tiers, 1) is null or v_total_w <= 0 then
    raise exception 'drop_pool_empty';
  end if;

  -- Charge player atomically BEFORE rolling
  if v_pay = 'coins' then
    if v_drop.cost_coins is null or v_drop.cost_coins <= 0 then
      raise exception 'coins_not_accepted';
    end if;
    v_cost := v_drop.cost_coins;
    v_new_coins := public.adjust_coins_internal(v_uid, -v_cost);
    select balance into v_new_balance from public.wallets where user_id = v_uid;
  else
    v_pay := 'yadro';
    if v_drop.cost_yadro is null or v_drop.cost_yadro <= 0 then
      raise exception 'yadro_not_accepted';
    end if;
    v_cost := v_drop.cost_yadro;
    v_new_balance := public.apply_wallet_debit_internal(
      v_uid, v_cost, 'drop_open', v_drop.id, 'Drop opening: ' || v_drop.name,
      jsonb_build_object('drop_id', v_drop.id)
    );
    select coalesce(coins_balance, 0) into v_new_coins from public.wallets where user_id = v_uid;
  end if;

  -- Step 1: CSPRNG rarity selection (pgcrypto gen_random_bytes)
  v_rand_u64 := (('x' || encode(gen_random_bytes(8), 'hex'))::bit(64)::bigint) & 9223372036854775807;
  v_roll := ((v_rand_u64 % 1000000)::numeric / 1000000::numeric) * v_total_w;

  for i in 1..array_length(v_avail_tiers, 1) loop
    v_acc := v_acc + v_avail_weights[i];
    if v_roll < v_acc then
      v_chosen_rarity := v_avail_tiers[i];
      exit;
    end if;
  end loop;
  if v_chosen_rarity is null then
    v_chosen_rarity := v_avail_tiers[array_length(v_avail_tiers, 1)];
  end if;

  -- Step 2: CSPRNG specific reward selection inside chosen rarity
  select coalesce(sum(weight), 0) into v_total_rw
    from public.drop_rewards
   where drop_id = v_drop.id and rarity = v_chosen_rarity and active = true;

  v_rand_u64 := (('x' || encode(gen_random_bytes(8), 'hex'))::bit(64)::bigint) & 9223372036854775807;
  v_rw_roll := v_rand_u64 % greatest(1, v_total_rw);

  for v_r in
    select * from public.drop_rewards
     where drop_id = v_drop.id and rarity = v_chosen_rarity and active = true
     order by id
  loop
    v_rw_acc := v_rw_acc + v_r.weight;
    if v_rw_roll < v_rw_acc then
      v_reward := v_r;
      exit;
    end if;
  end loop;

  -- Grant reward atomically
  if v_reward.reward_type = 'yadro' and v_reward.amount > 0 then
    perform public.award_currency(v_uid, v_reward.amount, 'drop_reward', 'drop:' || v_drop.id);
    select balance into v_new_balance from public.wallets where user_id = v_uid;
  elsif v_reward.reward_type = 'coins' and v_reward.amount > 0 then
    v_new_coins := public.adjust_coins_internal(v_uid, v_reward.amount);
  elsif v_reward.reward_type = 'xp' and v_reward.amount > 0 then
    update public.profiles set xp = xp + v_reward.amount where id = v_uid;
  elsif v_reward.reward_type = 'skin' and v_reward.shop_item_id is not null then
    insert into public.user_items (user_id, item_id)
    values (v_uid, v_reward.shop_item_id)
    on conflict (user_id, item_id) do nothing;
  end if;

  if v_reward.reward_type in ('core', 'effect', 'item', 'collectible') then
    v_item_key := 'drop_rw_' || v_reward.id::text;
    insert into public.user_drop_inventory (
      user_id, reward_id, item_key, rarity, reward_type, name, description, image_url, quantity
    ) values (
      v_uid, v_reward.id, v_item_key, v_reward.rarity, v_reward.reward_type,
      v_reward.name, v_reward.description, v_reward.image_url, greatest(1, v_reward.amount)
    )
    on conflict (user_id, item_key) do update
      set quantity = public.user_drop_inventory.quantity + greatest(1, v_reward.amount);
  end if;

  v_proof := jsonb_build_object(
    'algorithm', 'pgcrypto-gen_random_bytes-64bit',
    'total_weight', v_total_w,
    'rarity_roll', round(v_roll, 4),
    'commitment', encode(digest(v_uid::text || ':' || v_drop.id || ':' || v_reward.id::text || ':' || now()::text, 'sha256'), 'hex')
  );

  insert into public.drop_history (
    user_id, drop_id, reward_id, rarity, reward_type, reward_name, reward_amount,
    shop_item_id, cost_currency, cost_amount, idempotency_key, rng_proof
  ) values (
    v_uid, v_drop.id, v_reward.id, v_reward.rarity, v_reward.reward_type, v_reward.name,
    v_reward.amount, v_reward.shop_item_id, v_pay, v_cost, v_key, v_proof
  ) returning id into v_hist_id;

  return jsonb_build_object(
    'ok', true,
    'idempotent_replay', false,
    'history_id', v_hist_id,
    'drop_id', v_drop.id,
    'reward_id', v_reward.id,
    'rarity', v_reward.rarity,
    'reward_type', v_reward.reward_type,
    'reward_name', v_reward.name,
    'reward_description', v_reward.description,
    'reward_amount', v_reward.amount,
    'shop_item_id', v_reward.shop_item_id,
    'is_limited', v_reward.is_limited,
    'cost_currency', v_pay,
    'cost_amount', v_cost,
    'balance', v_new_balance,
    'coins_balance', v_new_coins,
    'rng_proof', v_proof
  );
end;
$$;
revoke execute on function public.open_drop(text, text, text) from public, anon;
grant execute on function public.open_drop(text, text, text) to authenticated;

create or replace function public.get_my_drop_data()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'coins_balance', coalesce((select coins_balance from public.wallets where user_id = auth.uid()), 0),
    'vip_until', (select vip_until from public.profiles where id = auth.uid()),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id,
        'drop_id', h.drop_id,
        'reward_id', h.reward_id,
        'rarity', h.rarity,
        'reward_type', h.reward_type,
        'reward_name', h.reward_name,
        'reward_amount', h.reward_amount,
        'cost_currency', h.cost_currency,
        'cost_amount', h.cost_amount,
        'created_at', h.created_at
      ) order by h.created_at desc)
      from (
        select * from public.drop_history where user_id = auth.uid() order by created_at desc limit 40
      ) h
    ), '[]'::jsonb),
    'inventory', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id,
        'item_key', i.item_key,
        'rarity', i.rarity,
        'reward_type', i.reward_type,
        'name', i.name,
        'description', i.description,
        'image_url', i.image_url,
        'quantity', i.quantity,
        'acquired_at', i.acquired_at
      ) order by i.acquired_at desc)
      from public.user_drop_inventory i
      where i.user_id = auth.uid()
    ), '[]'::jsonb)
  );
$$;
revoke execute on function public.get_my_drop_data() from public, anon;
grant execute on function public.get_my_drop_data() to authenticated;

-- =====================================================================
-- 7. OWNER-LOCKED ADMIN RPCS (AUDIT-LOGGED)
-- =====================================================================
create or replace function public.admin_drops_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_caller_admin() then
    raise exception 'forbidden';
  end if;

  return jsonb_build_object(
    'total_opened', (select count(*) from public.drop_history),
    'by_rarity', coalesce((
      select jsonb_object_agg(rarity, cnt)
      from (select rarity, count(*) as cnt from public.drop_history group by rarity) s
    ), '{}'::jsonb),
    'configs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'slug', d.slug,
        'name', d.name,
        'description', d.description,
        'image_key', d.image_key,
        'cost_yadro', d.cost_yadro,
        'cost_coins', d.cost_coins,
        'rarity_weights', d.rarity_weights,
        'is_event', d.is_event,
        'starts_at', d.starts_at,
        'ends_at', d.ends_at,
        'active', d.active,
        'sort_order', d.sort_order,
        'rewards', coalesce((
          select jsonb_agg(to_jsonb(r) order by
            case r.rarity when 'SS' then 1 when 'S' then 2 when 'A' then 3 when 'B' then 4 when 'C' then 5 else 6 end,
            r.id
          )
          from public.drop_rewards r where r.drop_id = d.id
        ), '[]'::jsonb)
      ) order by d.sort_order, d.id)
      from public.drop_configs d
    ), '[]'::jsonb),
    'recent_history', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id,
        'user_id', h.user_id,
        'drop_id', h.drop_id,
        'rarity', h.rarity,
        'reward_type', h.reward_type,
        'reward_name', h.reward_name,
        'reward_amount', h.reward_amount,
        'cost_currency', h.cost_currency,
        'cost_amount', h.cost_amount,
        'created_at', h.created_at
      ) order by h.created_at desc)
      from (select * from public.drop_history order by created_at desc limit 50) h
    ), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(to_jsonb(p) order by p.sort_order, p.id)
      from public.shop_products p
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.admin_drops_summary() from public, anon;
grant execute on function public.admin_drops_summary() to authenticated;

create or replace function public.admin_upsert_drop_config(
  p_id text,
  p_name text,
  p_description text,
  p_cost_yadro integer,
  p_cost_coins integer,
  p_rarity_weights jsonb,
  p_is_event boolean default false,
  p_active boolean default true,
  p_image_key text default 'common',
  p_ends_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean_id text := lower(regexp_replace(trim(coalesce(p_id, '')), '[^a-z0-9_-]', '_', 'g'));
begin
  if not public.is_caller_admin() then raise exception 'forbidden'; end if;
  if length(v_clean_id) < 2 then raise exception 'invalid_drop_id'; end if;

  insert into public.drop_configs (
    id, slug, name, description, image_key, cost_yadro, cost_coins,
    rarity_weights, is_event, ends_at, active, updated_at
  ) values (
    v_clean_id, v_clean_id, trim(p_name), coalesce(p_description, ''),
    coalesce(nullif(p_image_key, ''), 'common'),
    p_cost_yadro, p_cost_coins, p_rarity_weights,
    coalesce(p_is_event, false), p_ends_at, coalesce(p_active, true), now()
  )
  on conflict (id) do update set
    name = excluded.name,
    description = excluded.description,
    image_key = excluded.image_key,
    cost_yadro = excluded.cost_yadro,
    cost_coins = excluded.cost_coins,
    rarity_weights = excluded.rarity_weights,
    is_event = excluded.is_event,
    ends_at = excluded.ends_at,
    active = excluded.active,
    updated_at = now();

  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'upsert_drop_config', v_clean_id || ' · ' || p_name);

  return jsonb_build_object('ok', true, 'id', v_clean_id);
end;
$$;
revoke execute on function public.admin_upsert_drop_config(text, text, text, integer, integer, jsonb, boolean, boolean, text, timestamptz) from public, anon;
grant execute on function public.admin_upsert_drop_config(text, text, text, integer, integer, jsonb, boolean, boolean, text, timestamptz) to authenticated;

create or replace function public.admin_upsert_drop_reward(
  p_id bigint,
  p_drop_id text,
  p_rarity text,
  p_reward_type text,
  p_name text,
  p_description text,
  p_amount integer,
  p_weight integer,
  p_shop_item_id integer default null,
  p_is_limited boolean default false,
  p_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_saved_id bigint;
begin
  if not public.is_caller_admin() then raise exception 'forbidden'; end if;

  if p_id is not null and p_id > 0 then
    update public.drop_rewards
       set rarity = p_rarity,
           reward_type = p_reward_type,
           name = trim(p_name),
           description = coalesce(p_description, ''),
           amount = greatest(0, coalesce(p_amount, 1)),
           weight = greatest(1, coalesce(p_weight, 100)),
           shop_item_id = p_shop_item_id,
           is_limited = coalesce(p_is_limited, false),
           active = coalesce(p_active, true)
     where id = p_id
     returning id into v_saved_id;
  else
    insert into public.drop_rewards (
      drop_id, rarity, reward_type, name, description, amount, weight, shop_item_id, is_limited, active
    ) values (
      p_drop_id, p_rarity, p_reward_type, trim(p_name), coalesce(p_description, ''),
      greatest(0, coalesce(p_amount, 1)), greatest(1, coalesce(p_weight, 100)),
      p_shop_item_id, coalesce(p_is_limited, false), coalesce(p_active, true)
    ) returning id into v_saved_id;
  end if;

  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'upsert_drop_reward', p_drop_id || ' · [' || p_rarity || '] ' || p_name);

  return jsonb_build_object('ok', true, 'id', v_saved_id);
end;
$$;
revoke execute on function public.admin_upsert_drop_reward(bigint, text, text, text, text, text, integer, integer, integer, boolean, boolean) from public, anon;
grant execute on function public.admin_upsert_drop_reward(bigint, text, text, text, text, text, integer, integer, integer, boolean, boolean) to authenticated;

create or replace function public.admin_delete_drop_reward(p_reward_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_caller_admin() then raise exception 'forbidden'; end if;
  delete from public.drop_rewards where id = p_reward_id;
  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'delete_drop_reward', 'reward_id=' || p_reward_id::text);
  return jsonb_build_object('ok', true);
end;
$$;
revoke execute on function public.admin_delete_drop_reward(bigint) from public, anon;
grant execute on function public.admin_delete_drop_reward(bigint) to authenticated;

create or replace function public.admin_toggle_shop_product(p_id text, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_caller_admin() then raise exception 'forbidden'; end if;
  update public.shop_products set active = p_active, updated_at = now() where id = p_id;
  insert into public.admin_log (admin_id, action, details)
  values (auth.uid(), 'toggle_shop_product', p_id || ' -> ' || p_active::text);
  return jsonb_build_object('ok', true, 'id', p_id, 'active', p_active);
end;
$$;
revoke execute on function public.admin_toggle_shop_product(text, boolean) from public, anon;
grant execute on function public.admin_toggle_shop_product(text, boolean) to authenticated;
