-- ============================================================
-- PUSHUP LEGENDS - Phase 15 stage 1 (idempotent)
-- (m-A) Rarity: add 'mythic' + 'limited'
-- (m-B) Limited: available_until + purchase_item_checked wrapper
-- (m-D) created_at for "YANGI" badge
-- Does NOT touch purchase_item, equip_item, record_rep, admin RPCs.
-- ============================================================

-- ---------- A) Extend rarity CHECK constraint ----------
-- Drop existing and recreate with new values (keeps all old values).
alter table public.shop_items drop constraint if exists shop_items_rarity_check;
alter table public.shop_items
  add constraint shop_items_rarity_check
  check (rarity in ('Oddiy','Noyob','Epik','Afsonaviy','mythic','limited'));

-- ---------- B) available_until for limited skins ----------
alter table public.shop_items
  add column if not exists available_until timestamptz;

-- ---------- D) created_at for "YANGI" badge ----------
alter table public.shop_items
  add column if not exists created_at timestamptz not null default now();

-- ---------- B) purchase_item_checked wrapper ----------
-- Checks available_until, then delegates to existing purchase_item.
-- Does NOT modify purchase_item.
create or replace function public.purchase_item_checked(p_item_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item public.shop_items%rowtype;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_item from public.shop_items where id = p_item_id and active = true;
  if not found then raise exception 'no_item'; end if;
  -- expired limited skin cannot be purchased
  if v_item.available_until is not null and v_item.available_until < now() then
    raise exception 'expired';
  end if;
  -- delegate to existing purchase_item (untouched)
  return public.purchase_item(p_item_id);
end;
$$;
grant execute on function public.purchase_item_checked(integer) to authenticated;

-- ---------- service_role grants ----------
grant select, insert, update, delete on public.shop_items to service_role;
grant select, insert, update, delete on public.user_items to service_role;
grant select, insert, update, delete on public.user_equipped to service_role;
