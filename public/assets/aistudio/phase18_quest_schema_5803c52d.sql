-- ============================================================
-- PUSHUP LEGENDS - Phase 18: Quest System Schema
-- Core tables for Daily/Weekly Quests, Quest Chains, Achievements v2
-- Idempotent. Safe to run on existing databases.
-- ============================================================

-- ---------- 1. quest_config: replaces/extends mission_config ----------
create table if not exists public.quest_config (
  id bigserial primary key,
  key text not null unique,                    -- stable key: "daily_pushups_10", "weekly_bosses_3"
  title text not null,
  description text not null default '',
  type text not null check (type in ('daily','weekly','chain')),
  difficulty text not null check (difficulty in ('easy','medium','hard','extreme','legendary')),
  category text not null check (category in ('pushups','bosses','streak','duel','social','special')),
  target_json jsonb not null default '{}',     -- {"metric":"pushups","value":50}
  reward_xp integer not null default 0,
  reward_currency integer not null default 0,
  reward_battlepass_xp integer not null default 0,
  reward_item_id integer,                      -- optional cosmetic unlock (FK to shop_items)
  sort_order integer not null default 0,
  active boolean not null default true,
  available_from timestamptz,                  -- for weekly rotation / limited events
  available_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- 2. user_quests: single source of truth for progress ----------
create table if not exists public.user_quests (
  user_id uuid not null references public.profiles(id) on delete cascade,
  quest_id bigint not null references public.quest_config(id) on delete cascade,
  period_start date not null,                  -- daily: today; weekly: monday; chain: start date
  progress integer not null default 0 check (progress >= 0),
  completed boolean not null default false,
  claimed_at timestamptz,
  claim_ref_id text,                           -- idempotency: "user_id:quest_id:period_start"
  updated_at timestamptz not null default now(),
  primary key (user_id, quest_id, period_start)
);
create index if not exists user_quests_period_idx on public.user_quests (user_id, period_start);
create index if not exists user_quests_claimed_idx on public.user_quests (user_id, completed, claimed_at) where completed and claimed_at is null;

-- ---------- 3. Quest Chains (multi-step progression) ----------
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
  quest_key text not null,                     -- references quest_config.key
  auto_start boolean not null default false,   -- start automatically when prereq done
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

-- ---------- 4. Achievements v2 (server-managed, tiered) ----------
create table if not exists public.achievement_config (
  id text primary key,                         -- stable key: "pushups_1000", "boss_slayer_10"
  title text not null,
  description text not null,
  emoji text not null default '',
  tier text not null check (tier in ('bronze','silver','gold','platinum','diamond','mythic')),
  category text not null check (category in ('pushups','bosses','level','streak','duel','social','special','collection')),
  criteria_json jsonb not null,                -- {"metric":"pushups",">=":1000}
  reward_xp integer not null default 0,
  reward_currency integer not null default 0,
  reward_item_id integer,
  hidden boolean not null default false,       -- secret achievements
  sort_order integer not null default 0,
  active boolean not null default true
);

-- Extend existing user_achievements with progress tracking
alter table public.user_achievements
  add column if not exists tier text check (tier in ('bronze','silver','gold','platinum','diamond','mythic')),
  add column if not exists progress integer not null default 0,
  add column if not exists max_progress integer;

-- ---------- 5. RLS Policies ----------
alter table public.quest_config enable row level security;
alter table public.user_quests enable row level security;
alter table public.quest_chains enable row level security;
alter table public.quest_chain_steps enable row level security;
alter table public.user_quest_chains enable row level security;
alter table public.achievement_config enable row level security;

-- quest_config: read-only for all
drop policy if exists "quest_config_read" on public.quest_config;
create policy "quest_config_read" on public.quest_config for select to anon, authenticated using (true);

-- user_quests: own only, no direct writes (functions handle)
drop policy if exists "uq_select_own" on public.user_quests;
create policy "uq_select_own" on public.user_quests for select to authenticated using (user_id = auth.uid());
revoke all on public.user_quests from anon, authenticated;
grant select on public.user_quests to authenticated;

-- quest_chains: read-only
drop policy if exists "qc_read" on public.quest_chains;
create policy "qc_read" on public.quest_chains for select to anon, authenticated using (true);

-- quest_chain_steps: read-only
drop policy if exists "qcs_read" on public.quest_chain_steps;
create policy "qcs_read" on public.quest_chain_steps for select to anon, authenticated using (true);

-- user_quest_chains: own only
drop policy if exists "uqc_select_own" on public.user_quest_chains;
create policy "uqc_select_own" on public.user_quest_chains for select to authenticated using (user_id = auth.uid());
drop policy if exists "uqc_insert_own" on public.user_quest_chains;
create policy "uqc_insert_own" on public.user_quest_chains for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "uqc_update_own" on public.user_quest_chains;
create policy "uqc_update_own" on public.user_quest_chains for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.user_quest_chains from anon, authenticated;
grant select, insert, update on public.user_quest_chains to authenticated;

-- achievement_config: read-only
drop policy if exists "ach_cfg_read" on public.achievement_config;
create policy "ach_cfg_read" on public.achievement_config for select to anon, authenticated using (true);

-- user_achievements: extend existing policy (already own-only select)
-- Progress columns are now included in select

-- ---------- 6. Seed Daily Quests (migrate existing 4 missions + add 2) ----------
insert into public.quest_config (key, title, description, type, difficulty, category, target_json, reward_xp, reward_currency, reward_battlepass_xp, sort_order) values
  ('daily_pushups_10',  '10 Push-ups',      'Do 10 push-ups today', 'daily', 'easy',      'pushups',  '{"metric":"pushups","value":10}',  20, 5,  50, 1),
  ('daily_pushups_25',  '25 Push-ups',      'Do 25 push-ups today', 'daily', 'easy',      'pushups',  '{"metric":"pushups","value":25}',  40, 10, 100, 2),
  ('daily_pushups_50',  '50 Push-ups',      'Do 50 push-ups today', 'daily', 'medium',    'pushups',  '{"metric":"pushups","value":50}',  80, 20, 200, 3),
  ('daily_boss_1',      'Defeat 1 Boss',    'Beat any boss today',  'daily', 'medium',    'bosses',   '{"metric":"bosses_defeated","value":1}', 50, 15, 150, 4),
  ('daily_streak_1',    'Daily Active',     'Log in and do 1 rep',  'daily', 'easy',      'streak',   '{"metric":"active_days","value":1}', 10, 5,  25, 5),
  ('daily_duel_1',      'Duelist',          'Join 1 duel today',    'daily', 'medium',    'duel',     '{"metric":"duels_joined","value":1}', 30, 10, 75, 6)
on conflict (key) do update set
  title = excluded.title,
  description = excluded.description,
  type = excluded.type,
  difficulty = excluded.difficulty,
  category = excluded.category,
  target_json = excluded.target_json,
  reward_xp = excluded.reward_xp,
  reward_currency = excluded.reward_currency,
  reward_battlepass_xp = excluded.reward_battlepass_xp,
  sort_order = excluded.sort_order,
  active = excluded.active,
  updated_at = now();

-- ---------- 7. Seed Weekly Quests ----------
insert into public.quest_config (key, title, description, type, difficulty, category, target_json, reward_xp, reward_currency, reward_battlepass_xp, sort_order) values
  ('weekly_pushups_100', 'Centurion',       '100 push-ups this week', 'weekly', 'medium', 'pushups',  '{"metric":"pushups","value":100}', 200, 50,  500, 10),
  ('weekly_pushups_250', 'Iron Will',       '250 push-ups this week', 'weekly', 'hard',   'pushups',  '{"metric":"pushups","value":250}', 500, 100, 1000, 11),
  ('weekly_bosses_5',   'Boss Hunter',      'Defeat 5 bosses',       'weekly', 'hard',   'bosses',   '{"metric":"bosses_defeated","value":5}', 400, 80,  800, 12),
  ('weekly_streak_7',   'Week Warrior',     '7-day active streak',   'weekly', 'extreme','streak',   '{"metric":"streak_days","value":7}', 600, 150, 1200, 13),
  ('weekly_duels_3',    'Arena Master',     'Win 3 duels',           'weekly', 'hard',   'duel',     '{"metric":"duels_won","value":3}', 350, 75,  700, 14)
on conflict (key) do update set
  title = excluded.title,
  description = excluded.description,
  type = excluded.type,
  difficulty = excluded.difficulty,
  category = excluded.category,
  target_json = excluded.target_json,
  reward_xp = excluded.reward_xp,
  reward_currency = excluded.reward_currency,
  reward_battlepass_xp = excluded.reward_battlepass_xp,
  sort_order = excluded.sort_order,
  active = excluded.active,
  updated_at = now();

-- ---------- 8. Seed Quest Chains (3 initial linear chains) ----------
insert into public.quest_chains (key, title, description, difficulty, reward_xp, reward_currency, reward_item_id) values
  ('chain_novice_path', 'Novice Path',       'Start your journey: 10 push-ups → 25 push-ups → Defeat 1 boss', 'easy',      500,  100, null),
  ('chain_boss_hunter', 'Boss Hunter Path',  'Conquer bosses: Defeat 1 boss → 50 push-ups → Defeat 3 bosses', 'medium',   1000, 200, null),
  ('chain_legend_path', 'Path of the Legend','Complete the journey from novice to legend', 'legendary', 2000, 500, 12) -- mythic skin id 12
on conflict (key) do update set
  title = excluded.title,
  description = excluded.description,
  difficulty = excluded.difficulty,
  reward_xp = excluded.reward_xp,
  reward_currency = excluded.reward_currency,
  reward_item_id = excluded.reward_item_id,
  active = excluded.active;

-- Chain steps: Novice Path (3 steps) - use chain key lookup for idempotent chain_id
insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 1, 'daily_pushups_10', true from public.quest_chains c where c.key = 'chain_novice_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 2, 'daily_pushups_25', true from public.quest_chains c where c.key = 'chain_novice_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 3, 'daily_boss_1', true from public.quest_chains c where c.key = 'chain_novice_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

-- Chain steps: Boss Hunter Path (3 steps)
insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 1, 'daily_boss_1', true from public.quest_chains c where c.key = 'chain_boss_hunter'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 2, 'daily_pushups_50', true from public.quest_chains c where c.key = 'chain_boss_hunter'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 3, 'weekly_bosses_5', true from public.quest_chains c where c.key = 'chain_boss_hunter'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

-- Chain steps: Legend Path (5 steps)
insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 1, 'daily_pushups_10', true from public.quest_chains c where c.key = 'chain_legend_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 2, 'daily_pushups_25', true from public.quest_chains c where c.key = 'chain_legend_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 3, 'daily_boss_1', true from public.quest_chains c where c.key = 'chain_legend_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 4, 'weekly_pushups_100', true from public.quest_chains c where c.key = 'chain_legend_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

insert into public.quest_chain_steps (chain_id, step_order, quest_key, auto_start)
select c.id, 5, 'weekly_bosses_5', true from public.quest_chains c where c.key = 'chain_legend_path'
on conflict (chain_id, step_order) do update set quest_key = excluded.quest_key, auto_start = excluded.auto_start;

-- ---------- 9. Seed Achievements v2 (migrate from static 10 + add tiers) ----------
insert into public.achievement_config (id, title, description, emoji, tier, category, criteria_json, reward_xp, reward_currency, sort_order) values
  ('first_rep',         'First Rep',          'Complete your first push-up',         '🎯', 'bronze',  'pushups',  '{"metric":"pushups",">=":1}',       50, 10, 1),
  ('pushups_100',       'Century',            'Reach 100 total push-ups',            '💯', 'bronze',  'pushups',  '{"metric":"pushups",">=":100}',    100, 25, 2),
  ('pushups_500',       'Iron Body',          'Reach 500 total push-ups',            '🔥', 'silver',  'pushups',  '{"metric":"pushups",">=":500}',    300, 75, 3),
  ('pushups_1000',      'Millennium',         'Reach 1000 total push-ups',           '👑', 'gold',    'pushups',  '{"metric":"pushups",">=":1000}',   600, 150, 4),
  ('pushups_5000',      'Titan',              'Reach 5000 total push-ups',           '💪', 'platinum','pushups',  '{"metric":"pushups",">=":5000}',   2000, 500, 5),
  ('pushups_10000',     'Legend',             'Reach 10000 total push-ups',          '🐉', 'diamond', 'pushups',  '{"metric":"pushups",">=":10000}',  5000, 1000, 6),
  ('first_boss',        'Boss Slayer',        'Defeat your first boss',              '⚔️', 'bronze',  'bosses',   '{"metric":"bosses_defeated",">=":1}', 100, 25, 10),
  ('bosses_10',         'Boss Hunter',        'Defeat 10 bosses',                    '🏹', 'silver',  'bosses',   '{"metric":"bosses_defeated",">=":10}', 300, 75, 11),
  ('bosses_50',         'Boss Master',        'Defeat 50 bosses',                    '🗡️', 'gold',    'bosses',   '{"metric":"bosses_defeated",">=":50}', 800, 200, 12),
  ('level_10',          'Rising Star',        'Reach level 10',                      '⭐', 'bronze',  'level',    '{"metric":"level",">=":10}',       200, 50, 20),
  ('level_25',          'Champion',           'Reach level 25',                      '🏆', 'silver',  'level',    '{"metric":"level",">=":25}',       500, 100, 21),
  ('level_50',          'Pushup Legend',      'Reach max level 50',                  '🐉', 'mythic',  'level',    '{"metric":"level",">=":50}',       2000, 500, 22),
  ('streak_7',          'Week Streak',        '7-day activity streak',               '📅', 'bronze',  'streak',   '{"metric":"streak",">=":7}',       150, 30, 30),
  ('streak_30',         'Monthly Master',     '30-day activity streak',              '🗓️', 'gold',    'streak',   '{"metric":"streak",">=":30}',       1000, 250, 31),
  ('duel_wins_10',      'Duelist',            'Win 10 duels',                        '🤺', 'silver',  'duel',     '{"metric":"duels_won",">=":10}',    300, 75, 40),
  ('duel_wins_50',      'Arena Champion',     'Win 50 duels',                        '🏟️', 'gold',    'duel',     '{"metric":"duels_won",">=":50}',    800, 200, 41)
on conflict (id) do update set
  title = excluded.title,
  description = excluded.description,
  emoji = excluded.emoji,
  tier = excluded.tier,
  category = excluded.category,
  criteria_json = excluded.criteria_json,
  reward_xp = excluded.reward_xp,
  reward_currency = excluded.reward_currency,
  sort_order = excluded.sort_order,
  active = excluded.active;

-- ---------- 10. Backfill existing user_achievements with tier/progress ----------
do $$
declare
  v_ach record;
  v_profile public.profiles%rowtype;
  v_current_value integer;
  v_target_value integer;
  v_tier text;
begin
  for v_ach in select * from public.achievement_config where active = true loop
    v_target_value := (v_ach.criteria_json->>'>=')::int;
    v_tier := v_ach.tier;

    for v_profile in select p.* from public.profiles p
      join public.user_achievements ua on ua.user_id = p.id
      where ua.achievement_id = v_ach.id
      and (ua.tier is null or ua.progress = 0) loop

      -- Compute current value based on metric
      if v_ach.criteria_json->>'metric' = 'pushups' then
        v_current_value := v_profile.pushups;
      elsif v_ach.criteria_json->>'metric' = 'level' then
        v_current_value := public.get_level(v_profile.xp);
      elsif v_ach.criteria_json->>'metric' = 'streak' then
        v_current_value := v_profile.streak;
      elsif v_ach.criteria_json->>'metric' = 'bosses_defeated' then
        v_current_value := array_length(v_profile.completed, 1);
      elsif v_ach.criteria_json->>'metric' = 'duels_won' then
        select count(*) into v_current_value from public.duels where winner_id = v_profile.id;
      else
        v_current_value := 0;
      end if;

      update public.user_achievements
        set tier = v_tier, progress = v_current_value, max_progress = v_target_value
      where user_id = v_profile.id and achievement_id = v_ach.id;
    end loop;
  end loop;
end $$;

-- ---------- 11. Grant service_role on new tables ----------
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;