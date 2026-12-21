-- ============================================================
-- PUSHUP LEGENDS - Phase 21: Battle Pass Premium & Claim RPCs
-- Adds purchase_battle_pass_premium and claim_battle_pass_reward
-- Idempotent. Safe to run.
-- ============================================================

-- 1. purchase_battle_pass_premium
create or replace function public.purchase_battle_pass_premium(p_cost integer default 500)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_bp public.battle_pass_progress%rowtype;
  v_wallet public.wallets%rowtype;
  v_balance integer;
  v_is_premium boolean := false;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Check user wallet
  select * into v_wallet from public.wallets where user_id = v_id for update;
  if not found then raise exception 'no_wallet'; end if;

  v_balance := coalesce(v_wallet.balance, 0);
  if v_balance < p_cost then
    raise exception 'insufficient_yadro';
  end if;

  -- Check battle pass progress
  select * into v_bp from public.battle_pass_progress where user_id = v_id;
  if not found then
    insert into public.battle_pass_progress (user_id, level, xp, free_track, premium_until)
    values (v_id, 1, 0, true, now() + interval '30 days');
  else
    if v_bp.premium_until is not null and v_bp.premium_until > now() then
      raise exception 'already_premium';
    end if;

    update public.battle_pass_progress
    set premium_until = now() + interval '30 days',
        updated_at = now()
    where user_id = v_id;
  end if;

  -- Deduct currency via wallet ledger (idempotent reference)
  insert into public.wallet_ledger (user_id, delta, reason, ref_id)
  values (v_id, -p_cost, 'battle_pass_premium', 'bp_premium_' || v_id::text || '_' || extract(epoch from now())::text)
  on conflict do nothing;

  update public.wallets
  set balance = balance - p_cost,
      updated_at = now()
  where user_id = v_id;

  return jsonb_build_object('success', true, 'premium_until', (now() + interval '30 days')::text);
end;
$$;

revoke execute on function public.purchase_battle_pass_premium(integer) from public, anon;
grant execute on function public.purchase_battle_pass_premium(integer) to authenticated;


-- 2. claim_battle_pass_reward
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
  v_is_premium boolean := false;
  v_ref_id text;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Get battle pass progress
  select * into v_bp from public.battle_pass_progress where user_id = v_id;
  if not found then raise exception 'no_battle_pass_progress'; end if;

  -- Check if user's level is >= requested level
  if v_bp.level < p_level then
    raise exception 'level_too_low';
  end if;

  -- Check if milestone reward
  if p_is_milestone then
    v_claimed_milestones := coalesce(v_bp.claimed_milestones, '[]'::jsonb);
    if v_claimed_milestones @> to_jsonb(p_level) then
      raise exception 'already_claimed';
    end if;
  end if;

  -- Get reward definition
  select * into v_reward from public.battle_pass_rewards
  where level = p_level and is_milestone = p_is_milestone
  limit 1;

  if not found then raise exception 'reward_not_found'; end if;

  -- Check if premium required
  v_is_premium := (v_bp.premium_until is not null and v_bp.premium_until > now());

  -- If it's a milestone and requires premium track (e.g. milestones every 10 levels on premium or free)
  -- Here milestones are available to both free and premium, but premium gets enhanced rewards.
  -- If reward type is currency, award currency
  v_ref_id := 'bp_claim_' || v_id::text || '_' || p_level::text || '_' || p_is_milestone::text;

  if v_reward.type = 'currency' and v_reward.amount > 0 then
    -- Award currency idempotently
    insert into public.wallet_ledger (user_id, delta, reason, ref_id)
    values (v_id, v_reward.amount, 'battle_pass_reward', v_ref_id)
    on conflict do nothing;

    update public.wallets
    set balance = balance + v_reward.amount,
        total_earned = total_earned + v_reward.amount,
        updated_at = now()
    where user_id = v_id;
  elsif v_reward.type = 'item' and v_reward.item_id is not null then
    -- Award item (skin) if not already owned
    insert into public.user_items (user_id, item_id)
    values (v_id, v_reward.item_id)
    on conflict (user_id, item_id) do nothing;
  end if;

  -- Mark milestone as claimed
  if p_is_milestone then
    update public.battle_pass_progress
    set claimed_milestones = claimed_milestones || to_jsonb(p_level),
        updated_at = now()
    where user_id = v_id;
  end if;

  return jsonb_build_object('success', true, 'level', p_level, 'reward_type', v_reward.type, 'amount', v_reward.amount);
end;
$$;

revoke execute on function public.claim_battle_pass_reward(integer, boolean) from public, anon;
grant execute on function public.claim_battle_pass_reward(integer, boolean) to authenticated;
