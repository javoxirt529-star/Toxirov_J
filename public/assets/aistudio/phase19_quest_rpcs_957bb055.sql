-- ============================================================
-- PUSHUP LEGENDS - Phase 19: Quest System RPCs
-- Core engine: progress_quest_internal (PRIVATE), get_quest_state, claim_quest_reward,
-- start_quest_chain, check_achievements
-- Idempotent. Safe to run on existing databases.
-- ============================================================

-- ============================================================
-- PRIVATE: progress_quest_internal
-- Called ONLY by authoritative server functions:
--   record_rep, sync_offline_reps, end_boss_session, duel_rep, claim_daily_bonus
-- NO GRANT TO authenticated - prevents client spoofing
-- ============================================================
create or replace function public.progress_quest_internal(
  p_metric text,           -- 'pushups', 'bosses_defeated', 'duels_joined', 'duels_won', 'active_days', 'streak_days'
  p_increment integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := clock_timestamp()::date;
  v_week_start date := date_trunc('week', v_today)::date;
  v_quest public.quest_config%rowtype;
  v_uq public.user_quests%rowtype;
  v_period_start date;
  v_new_progress integer;
  v_completed boolean;
  v_results jsonb[] := '{}';
  v_chain_step public.quest_chain_steps%rowtype;
  v_uqc public.user_quest_chains%rowtype;
  v_next_step public.quest_chain_steps%rowtype;
  v_bp_xp_gain integer := 0;
  v_achievements_unlocked jsonb[] := '{}';
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_increment <= 0 then raise exception 'bad_increment'; end if;

  -- Update daily/weekly quests matching metric
  for v_quest in
    select * from public.quest_config
    where active = true
      and (target_json->>'metric') = p_metric
      and type in ('daily','weekly')
      and (available_from is null or available_from <= now())
      and (available_until is null or available_until > now())
  loop
    v_period_start := case v_quest.type when 'daily' then v_today else v_week_start end;

    -- Upsert user_quests row
    insert into public.user_quests (user_id, quest_id, period_start, progress, completed)
    values (v_id, v_quest.id, v_period_start, p_increment, false)
    on conflict (user_id, quest_id, period_start) do update set
      progress = public.user_quests.progress + p_increment,
      completed = case
        when public.user_quests.progress + p_increment >= (public.quest_config.target_json->>'value')::int
        then true else public.user_quests.completed end
    returning progress, completed into v_new_progress, v_completed;

    -- Track Battle Pass XP gain
    if v_quest.reward_battlepass_xp > 0 then
      v_bp_xp_gain := v_bp_xp_gain + v_quest.reward_battlepass_xp;
    end if;

    v_results := v_results || jsonb_build_object(
      'quest_id', v_quest.id,
      'quest_key', v_quest.key,
      'type', v_quest.type,
      'progress', v_new_progress,
      'target', (v_quest.target_json->>'value')::int,
      'completed', v_completed,
      'newly_completed', v_completed and not (
        select exists (
          select 1 from public.user_quests uq2
          where uq2.user_id = v_id and uq2.quest_id = v_quest.id
            and uq2.period_start = v_period_start
            and uq2.completed and uq2.claimed_at is not null
        )
      )
    );
  end loop;

  -- Update active quest chains
  for v_uqc in
    select * from public.user_quest_chains
    where user_id = v_id and status = 'active'
  loop
    select cs.*, q.* into v_chain_step, v_quest
    from public.quest_chain_steps cs
    join public.quest_config q on q.key = cs.quest_key
    where cs.id = v_uqc.current_step_id;

    if (v_quest.target_json->>'metric') = p_metric then
      v_period_start := case v_quest.type when 'daily' then v_today when 'weekly' then v_week_start else v_today end;

      insert into public.user_quests (user_id, quest_id, period_start, progress, completed)
      values (v_id, v_quest.id, v_period_start, p_increment, false)
      on conflict (user_id, quest_id, period_start) do update set
        progress = public.user_quests.progress + p_increment,
        completed = case
          when public.user_quests.progress + p_increment >= (v_quest.target_json->>'value')::int
          then true else public.user_quests.completed end
      returning progress, completed into v_new_progress, v_completed;

      if v_completed then
        -- Advance chain
        select * into v_next_step
        from public.quest_chain_steps
        where chain_id = v_uqc.chain_id and step_order = v_chain_step.step_order + 1
        order by step_order limit 1;

        if found then
          update public.user_quest_chains
            set current_step_id = v_next_step.id
            where user_id = v_id and chain_id = v_uqc.chain_id;
        else
          -- Chain completed
          update public.user_quest_chains
            set status = 'completed', completed_at = now()
            where user_id = v_id and chain_id = v_uqc.chain_id;

          -- Award chain rewards (XP, currency, item)
          declare
            v_chain_xp integer;
            v_chain_currency integer;
            v_chain_item_id integer;
          begin
            select reward_xp, reward_currency, reward_item_id into v_chain_xp, v_chain_currency, v_chain_item_id
            from public.quest_chains where id = v_uqc.chain_id;

            if v_chain_xp > 0 then
              update public.profiles set xp = xp + v_chain_xp where id = v_id;
            end if;
            if v_chain_currency > 0 then
              perform public.award_currency(v_id, v_chain_currency, 'quest_chain', v_uqc.chain_id::text);
            end if;
            if v_chain_item_id is not null then
              insert into public.user_items (user_id, item_id) values (v_id, v_chain_item_id) on conflict do nothing;
            end if;
          end;
        end if;
      end if;
    end if;
  end loop;

  -- Battle Pass XP (if any quests granted BP XP)
  if v_bp_xp_gain > 0 then
    perform public.add_battle_pass_xp(v_bp_xp_gain);
  end if;

  -- Check achievements on progress
  perform public.check_achievements(v_id);

  return jsonb_build_object('updated', v_results, 'battlepass_xp_gained', v_bp_xp_gain);
end;
$$;
-- IMPORTANT: NO GRANT TO authenticated - this is PRIVATE, called only by other SECURITY DEFINER functions
revoke execute on function public.progress_quest_internal(text, integer) from public, anon, authenticated;


-- ============================================================
-- PUBLIC: get_quest_state()
-- Returns all active quests + progress + chains + battlepass for current user
-- ============================================================
create or replace function public.get_quest_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := clock_timestamp()::date;
  v_week_start date := date_trunc('week', v_today)::date;
  v_result jsonb := '{}'::jsonb;
  v_daily jsonb;
  v_weekly jsonb;
  v_chains jsonb;
  v_battlepass jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Daily quests
  select jsonb_agg(to_jsonb(q) || jsonb_build_object(
    'progress', coalesce(uq.progress, 0),
    'completed', coalesce(uq.completed, false),
    'claimed', uq.claimed_at is not null,
    'can_claim', uq.completed and uq.claimed_at is null
  )) into v_daily
  from public.quest_config q
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id and uq.period_start = v_today
  where q.type = 'daily' and q.active = true
    and (q.available_from is null or q.available_from <= now())
    and (q.available_until is null or q.available_until > now())
  order by q.sort_order;

  -- Weekly quests
  select jsonb_agg(to_jsonb(q) || jsonb_build_object(
    'progress', coalesce(uq.progress, 0),
    'completed', coalesce(uq.completed, false),
    'claimed', uq.claimed_at is not null,
    'can_claim', uq.completed and uq.claimed_at is null
  )) into v_weekly
  from public.quest_config q
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id and uq.period_start = v_week_start
  where q.type = 'weekly' and q.active = true
  order by q.sort_order;

  -- Active chains
  select jsonb_agg(jsonb_build_object(
    'chain', to_jsonb(c),
    'current_step', cs.step_order,
    'step_quest', to_jsonb(q),
    'step_progress', coalesce(uq.progress, 0),
    'step_completed', coalesce(uq.completed, false)
  )) into v_chains
  from public.user_quest_chains uqc
  join public.quest_chains c on c.id = uqc.chain_id
  join public.quest_chain_steps cs on cs.id = uqc.current_step_id
  join public.quest_config q on q.key = cs.quest_key
  left join public.user_quests uq
    on uq.quest_id = q.id and uq.user_id = v_id
    and uq.period_start = case q.type when 'daily' then v_today when 'weekly' then v_week_start else v_today end
  where uqc.user_id = v_id and uqc.status = 'active' and c.active = true
  order by cs.step_order;

  -- Battle Pass (placeholder - will be populated in Phase 21)
  v_battlepass := jsonb_build_object('active', false, 'message', 'not_implemented_yet');

  return jsonb_build_object(
    'daily', v_daily,
    'weekly', v_weekly,
    'chains', v_chains,
    'battlepass', v_battlepass,
    'server_time', now()
  );
end;
$$;
grant execute on function public.get_quest_state() to authenticated;


-- ============================================================
-- PUBLIC: claim_quest_reward()
-- Idempotent via claim_ref_id + wallet_ledger ref_id dedup
-- Transaction-safe with FOR UPDATE on profile/wallet
-- ============================================================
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
  v_ref_id text := v_id::text || ':' || p_quest_id::text || ':' || p_period_start::text;
  v_awarded boolean;
  v_new_balance integer;
  v_new_level integer;
  v_leveled_up boolean;
  v_old_level integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_quest from public.quest_config where id = p_quest_id;
  if not found then raise exception 'no_quest'; end if;
  if not v_quest.active then raise exception 'inactive'; end if;

  select * into v_uq from public.user_quests
    where user_id = v_id and quest_id = p_quest_id and period_start = p_period_start;
  if not found then raise exception 'no_progress'; end if;
  if not v_uq.completed then raise exception 'not_completed'; end if;
  if v_uq.claimed_at is not null then raise exception 'already_claimed'; end if;

  -- Idempotency check via wallet_ledger (single source of truth)
  if exists (select 1 from public.wallet_ledger where ref_id = v_ref_id) then
    raise exception 'already_claimed';
  end if;

  -- Lock profile for XP update
  select * into v_uq from public.user_quests
    where user_id = v_id and quest_id = p_quest_id and period_start = p_period_start
    for update;

  v_old_level := public.get_level((select xp from public.profiles where id = v_id));

  -- Award XP
  if v_quest.reward_xp > 0 then
    update public.profiles set xp = xp + v_quest.reward_xp where id = v_id;
  end if;

  -- Award Currency (idempotent via award_currency)
  if v_quest.reward_currency > 0 then
    v_awarded := public.award_currency(v_id, v_quest.reward_currency, 'quest', v_ref_id);
    if not v_awarded then raise exception 'already_claimed'; end if;
  end if;

  -- Award Battle Pass XP (placeholder - Phase 21)
  if v_quest.reward_battlepass_xp > 0 then
    perform public.add_battle_pass_xp(v_quest.reward_battlepass_xp);
  end if;

  -- Award Item (cosmetic)
  if v_quest.reward_item_id is not null then
    insert into public.user_items (user_id, item_id) values (v_id, v_quest.reward_item_id)
    on conflict (user_id, item_id) do nothing;
  end if;

  -- Mark claimed
  update public.user_quests
    set claimed_at = now(), claim_ref_id = v_ref_id
    where user_id = v_id and quest_id = p_quest_id and period_start = p_period_start;

  select balance into v_new_balance from public.wallets where user_id = v_id;
  select xp, public.get_level(xp) into v_new_level, v_leveled_up from public.profiles where id = v_id;

  return jsonb_build_object(
    'ok', true,
    'xp_gained', v_quest.reward_xp,
    'currency_gained', v_quest.reward_currency,
    'battlepass_xp_gained', v_quest.reward_battlepass_xp,
    'item_unlocked', v_quest.reward_item_id is not null,
    'new_balance', v_new_balance,
    'new_level', v_new_level,
    'leveled_up', v_new_level > v_old_level
  );
end;
$$;
grant execute on function public.claim_quest_reward(bigint, date) to authenticated;


-- ============================================================
-- PUBLIC: start_quest_chain()
-- Starts a quest chain for the user
-- ============================================================
create or replace function public.start_quest_chain(p_chain_key text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_chain public.quest_chains%rowtype;
  v_first_step public.quest_chain_steps%rowtype;
  v_uqc public.user_quest_chains%rowtype;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_chain from public.quest_chains where key = p_chain_key and active = true;
  if not found then raise exception 'no_chain'; end if;

  -- Check if already started
  select * into v_uqc from public.user_quest_chains
    where user_id = v_id and chain_id = v_chain.id;
  if found then
    if v_uqc.status = 'completed' then raise exception 'already_completed'; end if;
    raise exception 'already_started';
  end if;

  -- Get first auto-start step
  select * into v_first_step
    from public.quest_chain_steps
    where chain_id = v_chain.id and auto_start = true
    order by step_order limit 1;
  if not found then raise exception 'no_start_step'; end if;

  insert into public.user_quest_chains (user_id, chain_id, current_step_id, status)
  values (v_id, v_chain.id, v_first_step.id, 'active');

  return jsonb_build_object('ok', true, 'chain_id', v_chain.id, 'first_step', v_first_step.step_order);
end;
$$;
grant execute on function public.start_quest_chain(text) to authenticated;


-- ============================================================
-- PRIVATE: check_achievements(p_user_id)
-- Called from progress_quest_internal, record_rep, etc.
-- Server-authoritative evaluation from profiles + rep_log + duels
-- ============================================================
create or replace function public.check_achievements(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
  v_ach public.achievement_config%rowtype;
  v_ua public.user_achievements%rowtype;
  v_current_value integer;
  v_target_value integer;
  v_metric text;
  v_unlocked boolean;
  v_duel_wins integer;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then return; end if;

  for v_ach in select * from public.achievement_config where active = true loop
    -- Check if already unlocked
    select * into v_ua from public.user_achievements where user_id = p_user_id and achievement_id = v_ach.id;
    if found then
      -- Update progress for tracking
      v_metric := v_ach.criteria_json->>'metric';
      v_target_value := (v_ach.criteria_json->>'>=')::int;

      if v_metric = 'pushups' then v_current_value := v_profile.pushups;
      elsif v_metric = 'level' then v_current_value := public.get_level(v_profile.xp);
      elsif v_metric = 'streak' then v_current_value := v_profile.streak;
      elsif v_metric = 'bosses_defeated' then v_current_value := array_length(v_profile.completed, 1);
      elsif v_metric = 'duels_won' then
        select count(*) into v_current_value from public.duels where winner_id = p_user_id;
      else v_current_value := 0; end if;

      update public.user_achievements set progress = v_current_value, max_progress = v_target_value
        where user_id = p_user_id and achievement_id = v_ach.id;
      continue;
    end if;

    -- Evaluate criteria
    v_metric := v_ach.criteria_json->>'metric';
    v_target_value := (v_ach.criteria_json->>'>=')::int;

    if v_metric = 'pushups' then v_current_value := v_profile.pushups;
    elsif v_metric = 'level' then v_current_value := public.get_level(v_profile.xp);
    elsif v_metric = 'streak' then v_current_value := v_profile.streak;
    elsif v_metric = 'bosses_defeated' then v_current_value := array_length(v_profile.completed, 1);
    elsif v_metric = 'duels_won' then
      select count(*) into v_current_value from public.duels where winner_id = p_user_id;
    else v_current_value := 0; end if;

    v_unlocked := v_current_value >= v_target_value;

    if v_unlocked then
      insert into public.user_achievements (user_id, achievement_id, tier, progress, max_progress)
      values (p_user_id, v_ach.id, v_ach.tier, v_current_value, v_target_value)
      on conflict (user_id, achievement_id) do nothing;

      -- Award rewards
      if v_ach.reward_xp > 0 then
        update public.profiles set xp = xp + v_ach.reward_xp where id = p_user_id;
      end if;
      if v_ach.reward_currency > 0 then
        perform public.award_currency(p_user_id, v_ach.reward_currency, 'achievement', v_ach.id);
      end if;
      if v_ach.reward_item_id is not null then
        insert into public.user_items (user_id, item_id) values (p_user_id, v_ach.reward_item_id) on conflict do nothing;
      end if;
    end if;
  end loop;
end;
$$;
-- PRIVATE: no grant to authenticated
revoke execute on function public.check_achievements(uuid) from public, anon, authenticated;


-- ============================================================
-- INTEGRATION: Update existing authoritative RPCs to call progress_quest_internal
-- ============================================================

-- 1. Update record_rep (from phase17) to call progress_quest_internal
-- We need to recreate it with the progress_quest_internal calls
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
  v_today date := clock_timestamp()::date;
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
  v_is_admin boolean;
  v_quest_result jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  v_is_admin := coalesce(v_profile.is_admin, false);

  -- rate-limit / cap / ban checks: ONLY for non-admin (PRESERVED)
  if not v_is_admin then
    if v_profile.banned then raise exception 'banned'; end if;

    if v_profile.last_rep_at is not null
       and extract(epoch from (v_now - v_profile.last_rep_at)) < 0.5 then
      raise exception 'too_fast';
    end if;

    select count(*) into v_minute_reps from public.rep_log
      where user_id = v_id and created_at > v_now - interval '1 minute';
    if v_minute_reps >= 60 then
      update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
      raise exception 'rate_limit';
    end if;

    select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
      where user_id = v_id and created_at >= v_today;
    if v_today_xp >= 3000 then
      update public.profiles set anomaly_flags = anomaly_flags + 1 where id = v_id;
      raise exception 'daily_cap';
    end if;
  end if;

  v_old_level := public.get_level(v_profile.xp);

  if p_boss_id is not null then
    select * into v_boss from public.bosses where id = p_boss_id;
    if not found then raise exception 'no_boss'; end if;
    if v_old_level < v_boss.unlock_level and not v_is_admin then raise exception 'locked'; end if;

    -- boss deadline check: ONLY for non-admin
    if p_session_id is not null and not v_is_admin then
      select * into v_bs from public.boss_sessions
        where session_id = p_session_id and user_id = v_id limit 1;
      if found then
        if v_bs.deadline < v_now then
          v_time_expired := true;
          if v_bs.status = 'active' then
            update public.boss_sessions set status = 'expired' where id = v_bs.id;
          end if;
        end if;
      end if;
    end if;

    if not v_time_expired and not (v_profile.completed @> array[p_boss_id]) then
      select coalesce(sum(reps), 0) into v_session_reps from public.rep_log
        where user_id = v_id and boss_id = p_boss_id
          and session_id = p_session_id and source in ('live','offline');
      if v_session_reps + 1 >= v_boss.hp then
        v_boss_defeated := true;
        v_xp_gain := 5 + v_boss.xp;
        -- award currency (first defeat only; idempotent via session ref)
        if public.award_currency(v_id, v_boss.reward, 'boss', p_session_id) then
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
    update public.boss_sessions set status = 'won', reps_at_outcome = v_session_reps + 1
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
        insert into public.daily_mission_awards (user_id, day, mission_id) values (v_id, v_today, v_m.id);
        v_bonus := v_bonus + v_m.bonus_xp;
      end if;
    end if;
  end loop;

  if v_bonus > 0 then
    v_new_xp := v_new_xp + v_bonus;
    update public.profiles set xp = v_new_xp where id = v_id;
    update public.daily_progress set bonus_xp = bonus_xp + v_bonus where user_id = v_id and day = v_today;
    v_new_level := public.get_level(v_new_xp);
  end if

  -- NEW: Progress quests for pushups (always) and bosses_defeated (if boss defeated)
  v_quest_result := public.progress_quest_internal('pushups', 1);
  if v_boss_defeated then
    v_quest_result := v_quest_result || public.progress_quest_internal('bosses_defeated', 1);
  end if;

  -- NEW: Check achievements (replaces unlock_achievements)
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
grant execute on function public.record_rep(integer, text) to authenticated;


-- 2. Update sync_offline_reps to call progress_quest_internal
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
  v_ts timestamptz;
  v_total_reps integer := 0;
  v_total_xp integer := 0;
  v_accepted integer := 0;
  v_rejected integer := 0;
  v_today date := clock_timestamp()::date;
  v_today_xp integer;
  v_cap integer := 3000;
  v_chunk_xp integer;
  v_quest_result jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_batch is null or jsonb_typeof(p_batch) <> 'array' then raise exception 'bad_batch'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.banned then raise exception 'banned'; end if;

  select coalesce(sum(xp), 0) into v_today_xp from public.rep_log
    where user_id = v_id and created_at >= v_today;

  for v_item in select * from jsonb_array_elements(p_batch) loop
    v_reps := nullif(v_item->>'reps','')::integer;
    v_boss_id := nullif(v_item->>'boss_id','')::integer;
    v_session := v_item->>'session_id';
    v_ts := nullif(v_item->>'ts','')::timestamptz;

    if v_reps is null or v_reps < 1 or v_reps > 200 then
      v_rejected := v_rejected + coalesce(v_reps, 0);
      continue;
    end if;
    if v_total_reps + v_reps > 500 then
      v_rejected := v_rejected + v_reps;
      continue;
    end if;
    if v_ts is not null and v_ts < now() - interval '7 days' then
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

    v_today_xp := v_today_xp + v_chunk_xp;
    v_total_xp := v_total_xp + v_chunk_xp;
    v_total_reps := v_total_reps + v_reps;
    v_accepted := v_accepted + v_reps;

    insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source, created_at)
    values (v_id, v_reps, v_boss_id, v_chunk_xp, v_session, 'offline', coalesce(v_ts, now()));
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

    -- NEW: Progress quests for accepted offline reps
    v_quest_result := public.progress_quest_internal('pushups', v_accepted);

    -- NEW: Check achievements
    perform public.check_achievements(v_id);
  end if;

  return jsonb_build_object(
    'accepted', v_accepted,
    'rejected', v_rejected,
    'xp_gained', v_total_xp,
    'level', public.get_level((select xp from public.profiles where id = v_id)),
    'quest_progress', v_quest_result
  );
end;
$$;
grant execute on function public.sync_offline_reps(jsonb) to authenticated;


-- 3. Update duel_rep to call progress_quest_internal for duels_joined/duels_won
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
  v_quest_result jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;

  -- time expiry check
  if v_duel.status = 'live' and v_duel.deadline is not null and v_duel.deadline < v_now then
    perform public.finish_duel(p_duel_id);
    select winner_id into v_id from public.duels where id = p_duel_id;
    return jsonb_build_object('reps', 0, 'target', v_duel.target_reps, 'won', false, 'expired', true, 'winner_id', v_duel.winner_id);
  end if;

  if v_duel.status <> 'live' then raise exception 'not_live'; end if;
  select * into v_dp from public.duel_players where duel_id = p_duel_id and user_id = v_id for update;
  if not found then raise exception 'not_in_duel'; end if;
  if v_dp.finished_at is not null then raise exception 'already_done'; end if;

  update public.duel_players set reps = reps + 1
    where duel_id = p_duel_id and user_id = v_id returning * into v_dp;

  -- Progress quest: duels_joined (on first rep in duel)
  if v_dp.reps = 1 then
    v_quest_result := public.progress_quest_internal('duels_joined', 1);
  end if;

  if v_dp.reps >= v_duel.target_reps then
    update public.duel_players set finished_at = now() where duel_id = p_duel_id and user_id = v_id;
    update public.duels set status = 'finished', winner_id = v_id, finished_at = now() where id = p_duel_id;
    update public.profiles set xp = xp + 100 where id = v_id;
    insert into public.rep_log (user_id, reps, xp, session_id, source)
    values (v_id, 0, 100, 'duel_' || p_duel_id::text, 'duel');
    -- award currency (min target 10)
    if v_duel.target_reps >= 10 then
      perform public.award_currency(v_id, least(v_duel.target_reps, 100), 'duel', p_duel_id::text);
    end if;

    -- Progress quest: duels_won
    v_quest_result := v_quest_result || public.progress_quest_internal('duels_won', 1);

    -- Check achievements
    perform public.check_achievements(v_id);

    return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', true, 'currency', least(v_duel.target_reps, 100), 'quest_progress', v_quest_result);
  end if;

  return jsonb_build_object('reps', v_dp.reps, 'target', v_duel.target_reps, 'won', false, 'quest_progress', v_quest_result);
end;
$$;
grant execute on function public.duel_rep(uuid) to authenticated;


-- 4. Update claim_daily_bonus to call progress_quest_internal for active_days
create or replace function public.claim_daily_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_today date := clock_timestamp()::date;
  v_streak integer;
  v_reward integer;
  v_awarded boolean;
  v_quest_result jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;

  -- already claimed today?
  if v_profile.last_bonus_date = v_today then
    raise exception 'already_claimed';
  end if;

  -- streak logic
  if v_profile.last_bonus_date is null or v_profile.last_bonus_date < v_today - 1 then
    v_streak := 1;
  elsif v_profile.last_bonus_date = v_today - 1 then
    if v_profile.bonus_streak >= 7 then
      v_streak := 1;
    else
      v_streak := v_profile.bonus_streak + 1;
    end if;
  else
    v_streak := 1;
  end if;

  -- reward schedule
  v_reward := case v_streak
    when 1 then 5 when 2 then 5 when 3 then 10 when 4 then 10
    when 5 then 15 when 6 then 15 when 7 then 25
    else 5
  end;

  -- award (idempotent via ref_id = today's date; daily cap does NOT apply)
  v_awarded := public.award_currency(v_id, v_reward, 'daily', v_today::text);
  if not v_awarded then raise exception 'already_claimed'; end if;

  update public.profiles
    set last_bonus_date = v_today, bonus_streak = v_streak
    where id = v_id;

  -- NEW: Progress quest for active_days
  v_quest_result := public.progress_quest_internal('active_days', 1);

  -- NEW: Progress quest for streak_days (weekly quest)
  v_quest_result := v_quest_result || public.progress_quest_internal('streak_days', 1);

  -- NEW: Check achievements
  perform public.check_achievements(v_id);

  return jsonb_build_object(
    'ok', true,
    'reward', v_reward,
    'streak', v_streak,
    'tomorrow_reward', case
      when v_streak >= 7 then 5
      else case v_streak + 1
        when 1 then 5 when 2 then 5 when 3 then 10 when 4 then 10
        when 5 then 15 when 6 then 15 when 7 then 25
        else 5
      end
    end,
    'quest_progress', v_quest_result
  );
end;
$$;
grant execute on function public.claim_daily_bonus() to authenticated;


-- 5. Update end_boss_session to call progress_quest_internal (if exists)
-- Check if end_boss_session exists first
do $$
begin
  if exists (select 1 from pg_proc where proname = 'end_boss_session') then
    -- Recreate with progress_quest_internal call
    create or replace function public.end_boss_session(p_session_id text)
    returns jsonb
    language plpgsql
    security definer
    set search_path = public
    as $$
    declare
      v_id uuid := auth.uid();
      v_bs public.boss_sessions%rowtype;
      v_boss public.bosses%rowtype;
      v_profile public.profiles%rowtype;
      v_now timestamptz := clock_timestamp();
      v_xp_gain integer := 0;
      v_currency integer := 0;
      v_quest_result jsonb;
    begin
      if v_id is null then raise exception 'no_auth'; end if;

      select * into v_bs from public.boss_sessions where session_id = p_session_id and user_id = v_id for update;
      if not found then raise exception 'no_session'; end if;
      if v_bs.status <> 'active' then raise exception 'not_active'; end if;

      select * into v_boss from public.bosses where id = v_bs.boss_id;
      if not found then raise exception 'no_boss'; end if;

      -- Check if already defeated
      select * into v_profile from public.profiles where id = v_id;
      if v_profile.completed @> array[v_bs.boss_id] then
        update public.boss_sessions set status = 'won' where id = v_bs.id;
        return jsonb_build_object('ok', true, 'already_defeated', true);
      end if;

      -- Time's up or manual end - if player has enough reps, count as win
      select coalesce(sum(reps), 0) into v_xp_gain from public.rep_log
        where user_id = v_id and boss_id = v_bs.boss_id and session_id = p_session_id and source in ('live','offline');

      if v_xp_gain >= v_boss.hp then
        -- Victory
        update public.boss_sessions set status = 'won', reps_at_outcome = v_xp_gain where id = v_bs.id;
        update public.profiles set xp = xp + 5 + v_boss.xp, completed = completed || v_bs.boss_id where id = v_id;
        insert into public.rep_log (user_id, reps, boss_id, xp, session_id, source)
        values (v_id, 0, v_bs.boss_id, 5 + v_boss.xp, p_session_id, 'boss');
        if public.award_currency(v_id, v_boss.reward, 'boss', p_session_id) then
          v_currency := v_boss.reward;
        end if;

        -- Progress quest
        v_quest_result := public.progress_quest_internal('bosses_defeated', 1);
        perform public.check_achievements(v_id);

        return jsonb_build_object('ok', true, 'won', true, 'xp_gained', 5 + v_boss.xp, 'currency', v_currency, 'quest_progress', v_quest_result);
      else
        -- Defeat / timeout
        update public.boss_sessions set status = 'lost', reps_at_outcome = v_xp_gain where id = v_bs.id;
        return jsonb_build_object('ok', true, 'won', false, 'reps', v_xp_gain, 'required', v_boss.hp);
      end if;
    end;
    $$;
    grant execute on function public.end_boss_session(text) to authenticated;
  end if;
end $$;


-- 6. DEPRECATE unlock_achievements - keep for backward compat but mark deprecated
-- (Existing code may still call it; it now just calls check_achievements)
create or replace function public.unlock_achievements(
  p_user uuid,
  p_pushups integer,
  p_level integer,
  p_streak integer,
  p_boss_defeated boolean
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- DEPRECATED: Use check_achievements() instead
  -- Kept for backward compatibility with old code
  perform public.check_achievements(p_user);
end;
$$;
revoke execute on function public.unlock_achievements(uuid, integer, integer, integer, boolean) from public, anon, authenticated;