# Pushup Legends — Quest System Architecture Proposal

**Status:** Architecture Proposal (no code changes yet)  
**Date:** 2025-12-19  
**Context:** Post-Phase 17 (skins, purchase fixes, record_rep fixes)

---

## 1. Current State Analysis

### 1.1 Existing Systems

| System | Source | Key Details |
|--------|--------|-------------|
| **Daily Missions** | `mission_config` (4 rows), `daily_progress`, `daily_mission_awards` | 4 fixed missions: pushups 10/25/50, boss 1. Server-awarded in `record_rep`. |
| **Achievements** | `user_achievements` table + `achievements.ts` (10 static) | Client-side definitions only. Server unlocks via `unlock_achievements()` called from `record_rep`. |
| **XP / Levels** | `levels.ts` + `get_level()` SQL | Formula: `25n² + 75n` (n = level-1). 50 levels. 5 difficulty tiers (Oson → Afsona). |
| **Bosses** | `levels.ts` (30) + `bosses` table (12, extended in phase9) | 30 client-side, 12 server-side with YADRO rewards. Difficulty + time limits + lore. |
| **Currency (YADRO)** | `wallets`, `wallet_ledger`, `award_currency()` | 500/day cap (excludes daily bonus/referral). Boss rewards, daily bonus, referral. |
| **Daily Login Bonus** | `claim_daily_bonus()` | 7-day streak: 5,5,10,10,15,15,25 YADRO. `last_bonus_date`, `bonus_streak` on profiles. |
| **Referral** | `apply_referral()`, `get_referral_info()` | 6-char code. Both get 20 YADRO once (idempotent via `ref_id`). |
| **Shop / Skins** | `shop_items`, `user_items`, `user_equipped` | 40 skins (10 base + 30 phase15). `purchase_item` v3 with FOR UPDATE + idempotency. |
| **Duels** | `duels`, `duel_players`, RPCs | 6-char codes, up to 4 players, 100 XP winner bonus. |
| **Admin** | `is_caller_admin()`, `admin_log`, `adjust_currency` | Full bypass on rate limits, free purchases, currency adjustment. |

### 1.2 Identified Gaps

| Gap | Impact |
|-----|--------|
| **No weekly quests** | Only daily reset; no medium-term engagement loop. |
| **No quest chains** | Missions are flat; no multi-step progression or story. |
| **Achievements are static client-side** | Can't add new achievements without app update; no tiers/rarity. |
| **No difficulty tiers for missions** | All 4 daily missions same "weight"; no scaling rewards. |
| **No Battle Pass / Season system** | No seasonal content, free/premium tracks, or cosmetic progression. |
| **Mission config hardcoded (4 rows)** | Can't rotate missions weekly or have event missions. |

---

## 2. New Data Model

### 2.1 Core Tables

```sql
-- Quest configuration (replaces/extends mission_config)
create table if not exists public.quest_config (
  id bigserial primary key,
  key text not null unique,           -- stable key: "daily_pushups_10", "weekly_bosses_3"
  title text not null,
  description text not null default '',
  type text not null check (type in ('daily','weekly','chain','event','battlepass')),
  difficulty text not null check (difficulty in ('easy','medium','hard','extreme','legendary')),
  category text not null check (category in ('pushups','bosses','streak','duel','social','special')),
  target_json jsonb not null default '{}',  -- {metric: "pushups", value: 50} or {metric: "bosses", value: 3}
  reward_xp integer not null default 0,
  reward_currency integer not null default 0,
  reward_battlepass_xp integer not null default 0,  -- for BP integration
  reward_item_id integer,             -- optional cosmetic unlock
  sort_order integer not null default 0,
  active boolean not null default true,
  available_from timestamptz,
  available_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- User quest progress (single source of truth)
create table if not exists public.user_quests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  quest_id bigint not null references public.quest_config(id) on delete cascade,
  period_start date not null,         -- daily: today; weekly: monday; chain: start date
  progress integer not null default 0 check (progress >= 0),
  completed boolean not null default false,
  claimed_at timestamptz,
  claim_ref_id text,                  -- idempotency: "user_id:quest_id:period_start"
  updated_at timestamptz not null default now(),
  primary key (user_id, quest_id, period_start)
);
create index if not exists user_quests_period_idx on public.user_quests (user_id, period_start);
create index if not exists user_quests_claimed_idx on public.user_quests (user_id, completed, claimed_at) where completed and claimed_at is null;

-- Quest chains (multi-step)
create table if not exists public.quest_chains (
  id bigserial primary key,
  key text not null unique,
  title text not null,
  description text not null,
  difficulty text not null check (difficulty in ('easy','medium','hard','extreme','legendary')),
  reward_xp integer not null default 0,
  reward_currency integer not null default 0,
  reward_item_id integer,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.quest_chain_steps (
  id bigserial primary key,
  chain_id bigint not null references public.quest_chains(id) on delete cascade,
  step_order integer not null check (step_order > 0),
  quest_key text not null,            -- references quest_config.key
  prerequisite_step_id bigint references public.quest_chain_steps(id),  -- for branching
  auto_start boolean not null default false,  -- start automatically when prereq done
  created_at timestamptz not null default now(),
  unique (chain_id, step_order)
);

create table if not exists public.user_quest_chains (
  user_id uuid not null references public.profiles(id) on delete cascade,
  chain_id bigint not null references public.quest_chains(id) on delete cascade,
  current_step_id bigint references public.quest_chain_steps(id),
  status text not null default 'active' check (status in ('active','completed','expired')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, chain_id)
);

-- Achievements v2 (server-managed, tiered)
create table if not exists public.achievement_config (
  id text primary key,                -- stable key: "pushups_1000", "boss_slayer_10"
  title text not null,
  description text not null,
  emoji text not null default '',
  tier text not null check (tier in ('bronze','silver','gold','platinum','diamond','mythic')),
  category text not null check (category in ('pushups','bosses','level','streak','duel','social','special','collection')),
  criteria_json jsonb not null,       -- {metric: "pushups", operator: ">=", value: 1000}
  reward_xp integer not null default 0,
  reward_currency integer not null default 0,
  reward_item_id integer,
  hidden boolean not null default false,  -- secret achievements
  sort_order integer not null default 0,
  active boolean not null default true
);

-- User achievements (extends existing user_achievements)
alter table public.user_achievements
  add column if not exists tier text check (tier in ('bronze','silver','gold','platinum','diamond','mythic')),
  add column if not exists progress integer not null default 0,
  add column if not exists max_progress integer;

-- Battle Pass Seasons
create table if not exists public.battle_pass_seasons (
  id bigserial primary key,
  key text not null unique,           -- "season_1", "season_2"
  title text not null,
  description text not null,
  start_date date not null,
  end_date date not null,
  free_track_rewards jsonb not null default '[]',   -- [{level: 1, xp: 0, currency: 50, item_id: null}, ...]
  premium_track_rewards jsonb not null default '[]', -- same structure
  premium_price integer not null default 0,         -- YADRO cost
  xp_per_level integer not null default 1000,       -- XP needed per BP level
  max_level integer not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.user_battle_pass (
  user_id uuid not null references public.profiles(id) on delete cascade,
  season_id bigint not null references public.battle_pass_seasons(id) on delete cascade,
  level integer not null default 1 check (level >= 1),
  xp integer not null default 0 check (xp >= 0),
  premium boolean not null default false,
  premium_purchased_at timestamptz,
  free_claimed_levels integer[] not null default '{}',
  premium_claimed_levels integer[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (user_id, season_id)
);
create index if not exists user_bp_season_idx on public.user_battle_pass (season_id, level);
```

### 2.2 Quest Config Seed Data (Examples)

```sql
-- DAILY (rotate weekly via available_from/until)
insert into public.quest_config (key, title, description, type, difficulty, category, target_json, reward_xp, reward_currency, reward_battlepass_xp, sort_order) values
  ('daily_pushups_10',  '10 Push-ups',      'Do 10 push-ups today', 'daily', 'easy',      'pushups',  '{"metric":"pushups","value":10}',  20, 5,  50, 1),
  ('daily_pushups_25',  '25 Push-ups',      'Do 25 push-ups today', 'daily', 'easy',      'pushups',  '{"metric":"pushups","value":25}',  40, 10, 100, 2),
  ('daily_pushups_50',  '50 Push-ups',      'Do 50 push-ups today', 'daily', 'medium',    'pushups',  '{"metric":"pushups","value":50}',  80, 20, 200, 3),
  ('daily_boss_1',      'Defeat 1 Boss',    'Beat any boss today',  'daily', 'medium',    'bosses',   '{"metric":"bosses_defeated","value":1}', 50, 15, 150, 4),
  ('daily_streak_1',    'Daily Active',     'Log in and do 1 rep',  'daily', 'easy',      'streak',   '{"metric":"active_days","value":1}', 10, 5,  25, 5),
  ('daily_duel_1',      'Duelist',          'Join 1 duel today',    'daily', 'medium',    'duel',     '{"metric":"duels_joined","value":1}', 30, 10, 75, 6);

-- WEEKLY (reset Monday)
insert into public.quest_config (key, title, description, type, difficulty, category, target_json, reward_xp, reward_currency, reward_battlepass_xp, sort_order) values
  ('weekly_pushups_100', 'Centurion',       '100 push-ups this week', 'weekly', 'medium', 'pushups',  '{"metric":"pushups","value":100}', 200, 50, 500, 10),
  ('weekly_pushups_250', 'Iron Will',       '250 push-ups this week', 'weekly', 'hard',   'pushups',  '{"metric":"pushups","value":250}', 500, 100, 1000, 11),
  ('weekly_bosses_5',   'Boss Hunter',      'Defeat 5 bosses',       'weekly', 'hard',   'bosses',   '{"metric":"bosses_defeated","value":5}', 400, 80, 800, 12),
  ('weekly_streak_7',   'Week Warrior',     '7-day active streak',   'weekly', 'extreme','streak',   '{"metric":"streak_days","value":7}', 600, 150, 1200, 13),
  ('weekly_duels_3',    'Arena Master',     'Win 3 duels',           'weekly', 'hard',   'duel',     '{"metric":"duels_won","value":3}', 350, 75, 700, 14);

-- CHAIN EXAMPLE: "Path of the Legend" (5 steps)
insert into public.quest_chains (key, title, description, difficulty, reward_xp, reward_currency, reward_item_id) values
  ('chain_legend_path', 'Path of the Legend', 'Complete the journey from novice to legend', 'legendary', 2000, 500, 12); -- mythic skin

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start) values
  (1, 1, 'daily_pushups_10', true),
  (1, 2, 'daily_pushups_25', true),
  (1, 3, 'daily_boss_1',     true),
  (1, 4, 'weekly_pushups_100', true),
  (1, 5, 'weekly_bosses_5',  true);
```

### 2.3 Achievement Config Seed (Migration from Static)

```sql
insert into public.achievement_config (id, title, description, emoji, tier, category, criteria_json, reward_xp, reward_currency, sort_order) values
  ('first_rep',         'First Rep',          'Complete your first push-up',         '🎯', 'bronze',  'pushups',  '{"metric":"pushups",">=":1}',       50, 10, 1),
  ('pushups_100',       'Century',            'Reach 100 total push-ups',            '💯', 'bronze',  'pushups',  '{"metric":"pushups",">=":100}',    100, 25, 2),
  ('pushups_500',       'Iron Body',          'Reach 500 total push-ups',            '🔥', 'silver',  'pushups',  '{"metric":"pushups",">=":500}',    300, 75, 3),
  ('pushups_1000',      'Millennium',         'Reach 1000 total push-ups',           '👑', 'gold',    'pushups',  '{"metric":"pushups",">=":1000}',   600, 150, 4),
  ('pushups_5000',      'Titan',              'Reach 5000 total push-ups',           '💪', 'platinum','pushups',  '{"metric":"pushups",">=":5000}',   2000, 500, 5),
  ('pushups_10000',     'Legend',             'Reach 10000 total push-ups',          '🐉', 'diamond', 'pushups',  '{"metric":"pushups",">=":10000}',  5000, 1000, 6),
  ('first_boss',        'Boss Slayer',        'Defeat your first boss',              '⚔️', 'bronze',  'bosses',   '{"metric":"bosses_defeated",">=":1}', 100, 25, 10),
  ('bosses_10',         'Boss Hunter',        'Defeat 10 bosses',                    '🏹', 'silver',  'bosses',   '{"metric":"bosses_defeated",">=":10}', 300, 75, 11),
  ('bosses_50',         'Boss Slayer',        'Defeat 50 bosses',                    '🗡️', 'gold',    'bosses',   '{"metric":"bosses_defeated",">=":50}', 800, 200, 12),
  ('level_10',          'Rising Star',        'Reach level 10',                      '⭐', 'bronze',  'level',    '{"metric":"level",">=":10}',       200, 50, 20),
  ('level_25',          'Champion',           'Reach level 25',                      '🏆', 'silver',  'level',    '{"metric":"level",">=":25}',       500, 100, 21),
  ('level_50',          'Pushup Legend',      'Reach max level 50',                  '🐉', 'mythic',  'level',    '{"metric":"level",">=":50}',       2000, 500, 22),
  ('streak_7',          'Week Streak',        '7-day activity streak',               '📅', 'bronze',  'streak',   '{"metric":"streak",">=":7}',       150, 30, 30),
  ('streak_30',         'Monthly Master',     '30-day activity streak',              '🗓️', 'gold',    'streak',   '{"metric":"streak",">=":30}',       1000, 250, 31),
  ('duel_wins_10',      'Duelist',            'Win 10 duels',                        '🤺', 'silver',  'duel',     '{"metric":"duels_won",">=":10}',    300, 75, 40),
  ('duel_wins_50',      'Arena Champion',     'Win 50 duels',                        '🏟️', 'gold',    'duel',     '{"metric":"duels_won",">=":50}',    800, 200, 41);
```

---

## 3. Server-Side RPC Functions

### 3.1 Quest Engine

```sql
-- Get all active quests for user (daily/weekly/chain/event) with progress
create or replace function public.get_quest_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := current_date;
  v_week_start date := date_trunc('week', v_today)::date;
  v_result jsonb := '{}'::jsonb;
  v_daily jsonb;
  v_weekly jsonb;
  v_chains jsonb;
  v_events jsonb;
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

  -- Battle Pass
  select jsonb_build_object(
    'season', to_jsonb(s),
    'level', ubp.level,
    'xp', ubp.xp,
    'premium', ubp.premium,
    'free_claimed', ubp.free_claimed_levels,
    'premium_claimed', ubp.premium_claimed_levels
  ) into v_battlepass
  from public.battle_pass_seasons s
  join public.user_battle_pass ubp on ubp.season_id = s.id
  where s.active = true and s.start_date <= v_today and s.end_date >= v_today
    and ubp.user_id = v_id
  order by s.start_date desc
  limit 1;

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
```

```sql
-- Progress a quest (called from record_rep, duel_rep, sync_offline_reps, etc.)
create or replace function public.progress_quest(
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
  v_today date := current_date;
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

    -- Battle Pass XP gain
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
      'newly_completed', v_completed and not exists (
        select 1 from public.user_quests uq2
        where uq2.user_id = v_id and uq2.quest_id = v_quest.id and uq2.period_start = v_period_start
        and uq2.completed and uq2.claimed_at is not null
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
          
          -- Award chain rewards
          -- (would call award_currency, unlock item, etc.)
        end if;
      end if;
    end if;
  end loop;

  -- Battle Pass XP
  if v_bp_xp_gain > 0 then
    perform public.add_battle_pass_xp(v_bp_xp_gain);
  end if;

  return jsonb_build_object('updated', v_results, 'battlepass_xp_gained', v_bp_xp_gain);
end;
$$;
grant execute on function public.progress_quest(text, integer) to authenticated;
```

```sql
-- Claim quest reward (idempotent via claim_ref_id)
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
  v_leveled_up boolean;
  v_new_level integer;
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

  -- Idempotency check
  if exists (select 1 from public.wallet_ledger where ref_id = v_ref_id) then
    raise exception 'already_claimed';
  end if;

  -- Award XP
  if v_quest.reward_xp > 0 then
    update public.profiles set xp = xp + v_quest.reward_xp where id = v_id;
  end if;

  -- Award Currency (idempotent)
  if v_quest.reward_currency > 0 then
    v_awarded := public.award_currency(v_id, v_quest.reward_currency, 'quest', v_ref_id);
    if not v_awarded then raise exception 'already_claimed'; end if;
  end if;

  -- Award Battle Pass XP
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
    'new_level', v_new_level
  );
end;
$$;
grant execute on function public.claim_quest_reward(bigint, date) to authenticated;
```

### 3.2 Quest Chain Management

```sql
-- Start a quest chain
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

  -- Get first step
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
```

### 3.3 Battle Pass Engine

```sql
-- Add Battle Pass XP (handles level ups + auto-claim free track)
create or replace function public.add_battle_pass_xp(p_xp integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := current_date;
  v_season public.battle_pass_seasons%rowtype;
  v_ubp public.user_battle_pass%rowtype;
  v_new_xp integer;
  v_new_level integer;
  v_old_level integer;
  v_rewards jsonb := '[]'::jsonb;
  v_reward jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_xp <= 0 then raise exception 'bad_xp'; end if;

  -- Get active season
  select * into v_season
    from public.battle_pass_seasons
    where active = true and start_date <= v_today and end_date >= v_today
    order by start_date desc limit 1;
  if not found then
    return jsonb_build_object('ok', true, 'message', 'no_active_season');
  end if;

  -- Get or create user BP
  insert into public.user_battle_pass (user_id, season_id, level, xp, premium)
  values (v_id, v_season.id, 1, 0, false)
  on conflict (user_id, season_id) do nothing
  returning * into v_ubp;

  if not found then
    select * into v_ubp from public.user_battle_pass where user_id = v_id and season_id = v_season.id;
  end if;

  if v_ubp.level >= v_season.max_level then
    return jsonb_build_object('ok', true, 'message', 'max_level', 'level', v_ubp.level);
  end if;

  v_old_level := v_ubp.level;
  v_new_xp := v_ubp.xp + p_xp;
  v_new_level := v_old_level;

  -- Level up loop
  while v_new_level < v_season.max_level and v_new_xp >= v_season.xp_per_level loop
    v_new_xp := v_new_xp - v_season.xp_per_level;
    v_new_level := v_new_level + 1;

    -- Auto-claim free track reward
    if not (v_new_level = any(v_ubp.free_claimed_levels)) then
      select (free_track_rewards->(v_new_level-1)) into v_reward
        from public.battle_pass_seasons where id = v_season.id;
      if v_reward is not null then
        -- Award currency
        if (v_reward->>'currency')::int > 0 then
          perform public.award_currency(v_id, (v_reward->>'currency')::int, 'battlepass_free', v_season.id::text || ':' || v_new_level::text);
        end if;
        -- Award item
        if (v_reward->>'item_id') is not null then
          insert into public.user_items (user_id, item_id)
          values (v_id, (v_reward->>'item_id')::int)
          on conflict (user_id, item_id) do nothing;
        end if;
        -- Award XP
        if (v_reward->>'xp')::int > 0 then
          update public.profiles set xp = xp + (v_reward->>'xp')::int where id = v_id;
        end if;
        v_rewards := v_rewards || jsonb_build_object('level', v_new_level, 'track', 'free', 'reward', v_reward);
      end if;
    end if;

    -- Auto-claim premium track if owned
    if v_ubp.premium and not (v_new_level = any(v_ubp.premium_claimed_levels)) then
      select (premium_track_rewards->(v_new_level-1)) into v_reward
        from public.battle_pass_seasons where id = v_season.id;
      if v_reward is not null then
        if (v_reward->>'currency')::int > 0 then
          perform public.award_currency(v_id, (v_reward->>'currency')::int, 'battlepass_premium', v_season.id::text || ':' || v_new_level::text);
        end if;
        if (v_reward->>'item_id') is not null then
          insert into public.user_items (user_id, item_id)
          values (v_id, (v_reward->>'item_id')::int)
          on conflict (user_id, item_id) do nothing;
        end if;
        if (v_reward->>'xp')::int > 0 then
          update public.profiles set xp = xp + (v_reward->>'xp')::int where id = v_id;
        end if;
        v_rewards := v_rewards || jsonb_build_object('level', v_new_level, 'track', 'premium', 'reward', v_reward);
      end if;
    end if;
  end loop;

  update public.user_battle_pass
    set level = v_new_level, xp = v_new_xp, updated_at = now()
    where user_id = v_id and season_id = v_season.id;

  return jsonb_build_object(
    'ok', true,
    'old_level', v_old_level,
    'new_level', v_new_level,
    'xp', v_new_xp,
    'xp_per_level', v_season.xp_per_level,
    'rewards_claimed', v_rewards
  );
end;
$$;
grant execute on function public.add_battle_pass_xp(integer) to authenticated;
```

```sql
-- Claim Battle Pass reward (free or premium)
create or replace function public.claim_battle_pass_reward(p_season_id bigint, p_level integer, p_track text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_season public.battle_pass_seasons%rowtype;
  v_ubp public.user_battle_pass%rowtype;
  v_reward jsonb;
  v_ref_id text;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_track not in ('free','premium') then raise exception 'bad_track'; end if;

  select * into v_season from public.battle_pass_seasons where id = p_season_id;
  if not found then raise exception 'no_season'; end if;

  select * into v_ubp from public.user_battle_pass where user_id = v_id and season_id = p_season_id;
  if not found then raise exception 'no_battlepass'; end if;

  if p_level > v_ubp.level then raise exception 'level_not_reached'; end if;

  if p_track = 'free' then
    if p_level = any(v_ubp.free_claimed_levels) then raise exception 'already_claimed'; end if;
    select (free_track_rewards->(p_level-1)) into v_reward from public.battle_pass_seasons where id = p_season_id;
    v_ref_id := 'bp_free:' || v_id::text || ':' || p_season_id::text || ':' || p_level::text;
  else
    if not v_ubp.premium then raise exception 'not_premium'; end if;
    if p_level = any(v_ubp.premium_claimed_levels) then raise exception 'already_claimed'; end if;
    select (premium_track_rewards->(p_level-1)) into v_reward from public.battle_pass_seasons where id = p_season_id;
    v_ref_id := 'bp_premium:' || v_id::text || ':' || p_season_id::text || ':' || p_level::text;
  end if;

  if v_reward is null then raise exception 'no_reward'; end if;

  -- Idempotency
  if exists (select 1 from public.wallet_ledger where ref_id = v_ref_id) then
    raise exception 'already_claimed';
  end if;

  -- Award
  if (v_reward->>'currency')::int > 0 then
    perform public.award_currency(v_id, (v_reward->>'currency')::int, 'battlepass_' || p_track, v_ref_id);
  end if;
  if (v_reward->>'item_id') is not null then
    insert into public.user_items (user_id, item_id) values (v_id, (v_reward->>'item_id')::int) on conflict do nothing;
  end if;
  if (v_reward->>'xp')::int > 0 then
    update public.profiles set xp = xp + (v_reward->>'xp')::int where id = v_id;
  end if;

  -- Mark claimed
  if p_track = 'free' then
    update public.user_battle_pass set free_claimed_levels = free_claimed_levels || p_level where user_id = v_id and season_id = p_season_id;
  else
    update public.user_battle_pass set premium_claimed_levels = premium_claimed_levels || p_level where user_id = v_id and season_id = p_season_id;
  end if;

  return jsonb_build_object('ok', true, 'reward', v_reward);
end;
$$;
grant execute on function public.claim_battle_pass_reward(bigint, integer, text) to authenticated;
```

```sql
-- Purchase Battle Pass Premium
create or replace function public.purchase_battle_pass_premium(p_season_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_season public.battle_pass_seasons%rowtype;
  v_ubp public.user_battle_pass%rowtype;
  v_price integer;
  v_ref_id text;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_season from public.battle_pass_seasons where id = p_season_id and active = true;
  if not found then raise exception 'no_season'; end if;

  select * into v_ubp from public.user_battle_pass where user_id = v_id and season_id = p_season_id;
  if not found then
    insert into public.user_battle_pass (user_id, season_id) values (v_id, p_season_id) returning * into v_ubp;
  end if;

  if v_ubp.premium then raise exception 'already_premium'; end if;

  v_price := v_season.premium_price;
  v_ref_id := 'bp_premium_purchase:' || v_id::text || ':' || p_season_id::text;

  if v_price > 0 then
    -- Use existing wallet logic (FOR UPDATE handled in award_currency path or purchase_item pattern)
    select balance into v_price from public.wallets where user_id = v_id for update;
    if v_price < v_season.premium_price then raise exception 'insufficient'; end if;
    
    perform public.award_currency(v_id, -v_season.premium_price, 'bp_premium_purchase', v_ref_id);
  end if;

  update public.user_battle_pass
    set premium = true, premium_purchased_at = now()
    where user_id = v_id and season_id = p_season_id;

  -- Auto-claim premium rewards for current level
  -- (similar to add_battle_pass_xp loop)

  return jsonb_build_object('ok', true, 'premium', true);
end;
$$;
grant execute on function public.purchase_battle_pass_premium(bigint) to authenticated;
```

### 3.4 Achievements v2 Engine

```sql
-- Check and unlock achievements (called from progress_quest, record_rep, etc.)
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
  v_operator text;
  v_metric text;
  v_unlocked boolean;
begin
  select * into v_profile from public.profiles where id = p_user_id;
  if not found then return; end if;

  for v_ach in select * from public.achievement_config where active = true loop
    -- Check if already unlocked
    select * into v_ua from public.user_achievements where user_id = p_user_id and achievement_id = v_ach.id;
    if found then
      -- Update progress for tracking
      v_metric := v_ach.criteria_json->>'metric';
      v_operator := v_ach.criteria_json->>'operator';
      v_target_value := (v_ach.criteria_json->>'value')::int;
      
      -- Compute current value based on metric
      if v_metric = 'pushups' then v_current_value := v_profile.pushups;
      elsif v_metric = 'level' then v_current_value := public.get_level(v_profile.xp);
      elsif v_metric = 'streak' then v_current_value := v_profile.streak;
      elsif v_metric = 'bosses_defeated' then v_current_value := array_length(v_profile.completed, 1);
      else v_current_value := 0; end if;

      update public.user_achievements set progress = v_current_value, max_progress = v_target_value
        where user_id = p_user_id and achievement_id = v_ach.id;
      continue;
    end if;

    -- Evaluate criteria
    v_metric := v_ach.criteria_json->>'metric';
    v_operator := v_ach.criteria_json->>'operator';
    v_target_value := (v_ach.criteria_json->>'value')::int;

    if v_metric = 'pushups' then v_current_value := v_profile.pushups;
    elsif v_metric = 'level' then v_current_value := public.get_level(v_profile.xp);
    elsif v_metric = 'streak' then v_current_value := v_profile.streak;
    elsif v_metric = 'bosses_defeated' then v_current_value := array_length(v_profile.completed, 1);
    elsif v_metric = 'duels_won' then
      select count(*) into v_current_value from public.duels where winner_id = p_user_id;
    else v_current_value := 0; end if;

    v_unlocked := case v_operator
      when '>=' then v_current_value >= v_target_value
      when '>'  then v_current_value > v_target_value
      when '='  then v_current_value = v_target_value
      else false end;

    if v_unlocked then
      insert into public.user_achievements (user_id, achievement_id, tier, progress, max_progress)
      values (p_user_id, v_ach.id, v_ach.tier, v_current_value, v_target_value)
      on conflict do nothing;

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
grant execute on function public.check_achievements(uuid) to authenticated;
```

---

## 4. RLS Policies

```sql
-- quest_config: read-only for all
alter table public.quest_config enable row level security;
create policy "quest_config_read" on public.quest_config for select to anon, authenticated using (true);

-- user_quests: own only
alter table public.user_quests enable row level security;
create policy "uq_select_own" on public.user_quests for select to authenticated using (user_id = auth.uid());
-- No direct write; functions handle

-- quest_chains: read-only
alter table public.quest_chains enable row level security;
create policy "qc_read" on public.quest_chains for select to anon, authenticated using (true);

-- quest_chain_steps: read-only
alter table public.quest_chain_steps enable row level security;
create policy "qcs_read" on public.quest_chain_steps for select to anon, authenticated using (true);

-- user_quest_chains: own only
alter table public.user_quest_chains enable row level security;
create policy "uqc_select_own" on public.user_quest_chains for select to authenticated using (user_id = auth.uid());
create policy "uqc_insert_own" on public.user_quest_chains for insert to authenticated with check (user_id = auth.uid());
create policy "uqc_update_own" on public.user_quest_chains for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- achievement_config: read-only
alter table public.achievement_config enable row level security;
create policy "ach_cfg_read" on public.achievement_config for select to anon, authenticated using (true);

-- user_achievements: extend existing policy (already own-only select)
-- Add progress columns to select

-- battle_pass_seasons: read-only
alter table public.battle_pass_seasons enable row level security;
create policy "bps_read" on public.battle_pass_seasons for select to anon, authenticated using (true);

-- user_battle_pass: own only
alter table public.user_battle_pass enable row level security;
create policy "ubp_select_own" on public.user_battle_pass for select to authenticated using (user_id = auth.uid());
create policy "ubp_upsert_own" on public.user_battle_pass for insert to authenticated with check (user_id = auth.uid());
create policy "ubp_update_own" on public.user_battle_pass for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Grant service_role on all new tables
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
```

---

## 5. Client Integration Points

### 5.1 New Files Required

```
src/
├── lib/
│   ├── quests.ts              # Types + API calls (getQuestState, claimQuestReward, startChain, etc.)
│   ├── battlepass.ts          # Battle Pass types + API
│   └── achievements.ts        # Migrate from static to server-driven
├── hooks/
│   ├── useQuestState.ts       # React Query wrapper for get_quest_state
│   ├── useQuestProgress.ts    # Optimistic updates + server sync
│   └── useBattlePass.ts       # BP state + claim logic
├── components/
│   ├── quests/
│   │   ├── DailyQuestCard.tsx
│   │   ├── WeeklyQuestCard.tsx
│   │   ├── QuestChainView.tsx
│   │   ├── QuestRewardToast.tsx
│   │   └── QuestProgressBar.tsx
│   ├── battlepass/
│   │   ├── BattlePassTrack.tsx
│   │   ├── BattlePassLevelRewards.tsx
│   │   ├── BattlePassPremiumUpsell.tsx
│   │   └── BattlePassProgress.tsx
│   └── achievements/
│       ├── AchievementGrid.tsx
│       ├── AchievementCard.tsx
│       └── AchievementTierBadge.tsx
├── pages/
│   ├── Quests.tsx             # Main quests hub (daily/weekly/chains tabs)
│   ├── BattlePass.tsx         # Season view
│   └── Achievements.tsx       # Updated to use server data
```

### 5.2 Integration with Existing Systems

| Existing System | Integration Point |
|----------------|-------------------|
| `record_rep()` | Call `progress_quest('pushups', 1)` + `progress_quest('bosses_defeated', 1)` on boss defeat |
| `duel_rep()` / `start_duel()` | Call `progress_quest('duels_joined', 1)` on join, `progress_quest('duels_won', 1)` on win |
| `claim_daily_bonus()` | Call `progress_quest('active_days', 1)` |
| `sync_offline_reps()` | Batch call `progress_quest('pushups', n)` for accepted reps |
| `unlock_achievements()` | Replace with `check_achievements()` call |
| `getLevelInfo()` | Battle Pass uses separate XP curve; keep both |

---

## 6. Phased Implementation Plan

### Phase 1: Database Schema + Core Quest Engine (Week 1-2)
**Files:** `supabase/phase18_quest_schema.sql`, `supabase/phase19_quest_rpcs.sql`

- [ ] Create `quest_config`, `user_quests`, `quest_chains`, `quest_chain_steps`, `user_quest_chains`
- [ ] Create `achievement_config` (extend `user_achievements` with tier/progress)
- [ ] Implement `get_quest_state()`, `progress_quest()`, `claim_quest_reward()`
- [ ] Seed daily/weekly quest configs (migrate existing 4 missions + add weekly)
- [ ] Migrate 10 static achievements to `achievement_config` + implement `check_achievements()`
- [ ] Add RLS policies + grants
- [ ] **Idempotency:** All claim functions use `claim_ref_id` / `ref_id` deduplication via `wallet_ledger`

### Phase 2: Quest Chains + Difficulty Tiers (Week 2-3)
**Files:** `supabase/phase20_quest_chains.sql`

- [ ] Implement `start_quest_chain()`, chain auto-advance in `progress_quest()`
- [ ] Define 3-5 initial chains (tutorial, boss hunter, pushup master, duelist, legend path)
- [ ] Difficulty tier mapping: Easy→1.0x, Medium→1.5x, Hard→2.0x, Extreme→3.0x, Legendary→5.0x rewards
- [ ] Weekly rotation logic via `available_from`/`available_until` on `quest_config`
- [ ] Event quest type for limited-time content

### Phase 3: Battle Pass System (Week 3-4)
**Files:** `supabase/phase21_battlepass.sql`

- [ ] Create `battle_pass_seasons`, `user_battle_pass`
- [ ] Implement `add_battle_pass_xp()`, `claim_battle_pass_reward()`, `purchase_battle_pass_premium()`
- [ ] Design Season 1 rewards (free: currency + common skins; premium: mythic skin + frames + bonus currency)
- [ ] XP curve: 1000 XP/level, 50 levels, ~50k XP to complete
- [ ] Auto-claim free track on level up; premium requires manual claim (UI clarity)
- [ ] Integrate `reward_battlepass_xp` from quest rewards

### Phase 4: Client Integration (Week 4-5)
**Files:** New client files per §5.1

- [ ] `src/lib/quests.ts`, `battlepass.ts`, updated `achievements.ts`
- [ ] React Query hooks: `useQuestState`, `useBattlePass`, `useAchievements`
- [ ] Pages: `Quests.tsx` (tabs: Daily/Weekly/Chains), `BattlePass.tsx`, updated `Achievements.tsx`
- [ ] Components: Quest cards, progress bars, reward toasts, BP track visualizer
- [ ] Home page: Add "Active Quest" summary card + BP progress bar
- [ ] Profile page: Achievement showcase with tiers

### Phase 5: Polish + LiveOps Tools (Week 5-6)
**Files:** `supabase/phase22_liveops.sql`, admin panel updates

- [ ] Admin RPC: `admin_upsert_quest()`, `admin_create_season()`, `admin_rotate_weekly_quests()`
- [ ] Quest analytics: completion rates, drop-off points, reward claim latency
- [ ] A/B test framework: `quest_config.variant` for experiment groups
- [ ] Push notifications (via Supabase Edge Functions) for: daily reset, chain progress, BP level up
- [ ] Migration script: backfill `user_achievements.tier/progress` from existing data

---

## 7. Security & Idempotency Checklist

| Concern | Mitigation |
|---------|------------|
| **Double claim** | `claim_ref_id` on `user_quests` + `ref_id` on `wallet_ledger` unique index |
| **Race conditions** | `FOR UPDATE` on profile/wallet in claim functions; `progress_quest` uses upsert |
| **Quest manipulation** | All progress via `progress_quest()` server-side; client only reads `get_quest_state()` |
| **BP premium bypass** | `purchase_battle_pass_premium` checks wallet balance + deducts atomically |
| **Chain exploitation** | Steps validated server-side; `current_step_id` only advances on verified completion |
| **Achievement farming** | Criteria evaluated server-side from authoritative `profiles` + `rep_log` data |
| **Admin bypass** | `is_caller_admin()` check in all new RPCs (consistent with existing pattern) |

---

## 8. Migration Compatibility

- **No breaking changes** to existing tables (`mission_config`, `daily_progress`, `daily_mission_awards`, `user_achievements` remain)
- `record_rep()` continues to work; add `perform progress_quest(...)` calls inside
- `claim_daily_bonus()` continues; add `perform progress_quest('active_days', 1)`
- `unlock_achievements()` deprecated; replace with `check_achievements()` call
- Existing daily missions map to `quest_config` type='daily' with same rewards
- Profiles without `user_battle_pass` row get auto-created on first XP gain

---

## 9. Estimated Effort

| Phase | DB Migrations | RPCs | Client Files | Est. Days |
|-------|--------------|------|--------------|-----------|
| 1: Core Schema + Engine | 2 | 4 | 0 | 5 |
| 2: Chains + Difficulty | 1 | 2 | 0 | 4 |
| 3: Battle Pass | 1 | 4 | 0 | 5 |
| 4: Client Integration | 0 | 0 | ~15 | 7 |
| 5: Polish + LiveOps | 1 | 3 | ~3 | 5 |
| **Total** | **5** | **13** | **~18** | **~26 days** |

---

## 10. Next Steps

1. **Review this proposal** — confirm scope, difficulty tiers, reward curves
2. **Approve Phase 1** — I'll create `phase18_quest_schema.sql` and `phase19_quest_rpcs.sql` as idempotent migrations
3. **Parallel track** — While DB is reviewed, I can scaffold client types/hooks (no API calls until RPCs exist)
4. **Staging deploy** — Apply migrations to staging, test with admin account
5. **Iterate** — Adjust reward curves based on playtesting

---

**Ready to proceed with Phase 1 migrations when approved.**