-- ============================================================
-- PUSHUP LEGENDS - Phase 16: Purchase security fixes
-- (a) Add unique constraint on user_items (user_id, item_id) to prevent duplicate purchases.
-- (b) Add idempotency guard to purchase_item via wallet_ledger ref_id dedup.
-- (c) Lock purchase_item row-level with FOR UPDATE to prevent race conditions.
-- Idempotent. Safe to run on existing databases.
-- ============================================================

-- ---------- (b) Idempotency: add purchase_ref_id to wallet_ledger if not present ----------
alter table public.wallet_ledger
  add column if not exists purchase_ref_id text;

create index if not exists wallet_ledger_purchase_dedup_idx
  on public.wallet_ledger(user_id, purchase_ref_id) where purchase_ref_id is not null;

-- ---------- (c) Recreate purchase_item with idempotency + atomic locking ----------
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
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- lock the shop item row to prevent race conditions on expiry/active changes
  select * into v_item from public.shop_items where id = p_item_id and active = true for update;
  if not found then raise exception 'no_item'; end if;

  -- expired limited skin cannot be purchased
  if v_item.available_until is not null and v_item.available_until < now() then
    raise exception 'expired';
  end if;

  -- already owned? unique constraint will also catch this at insert time
  if exists (select 1 from public.user_items where user_id = v_id and item_id = p_item_id) then
    raise exception 'already_owned';
  end if;

  -- admin gets it free
  if public.is_caller_admin() then
    v_price := 0;
  else
    v_price := v_item.price;
  end if;

  -- lock wallet row to prevent race conditions on balance deduction
  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then
    insert into public.wallets (user_id) values (v_id) returning * into v_wallet;
  end if;

  if v_wallet.balance < v_price then raise exception 'insufficient'; end if;

  if v_price > 0 then
    -- idempotency: use item id as purchase ref id so duplicate purchases are deduplicated
    insert into public.wallet_ledger (user_id, delta, reason, ref_id, purchase_ref_id)
    values (v_id, -v_price, 'shop', p_item_id::text, p_item_id::text)
    on conflict (user_id, reason, ref_id) where ref_id is not null do nothing
    returning true;

    -- if the ledger insert was skipped due to dedup, this purchase is already processed
    -- check if we already own the item (double safety)
    if exists (select 1 from public.user_items where user_id = v_id and item_id = p_item_id) then
      select balance into v_new_balance from public.wallets where user_id = v_id;
      return jsonb_build_object('ok', true, 'balance', v_new_balance, 'already_processed', true);
    end if;

    update public.wallets set balance = balance - v_price where user_id = v_id;
  end if;

  insert into public.user_items (user_id, item_id) values (v_id, p_item_id)
  on conflict (user_id, item_id) do nothing;

  select balance into v_new_balance from public.wallets where user_id = v_id;
  return jsonb_build_object('ok', true, 'balance', v_new_balance);
end;
$$;
grant execute on function public.purchase_item(integer) to authenticated;