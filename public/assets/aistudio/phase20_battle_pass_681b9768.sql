-- ============================================================
-- PUSHUP LEGENDS - Phase 20: Battle Pass System
-- 50-level increments with Free/Premium tracks
-- Milestone reward every 10 levels
-- Mythic skin at level 500
-- Idempotent. Safe to run on existing databases.
-- ============================================================

-- ============================================================
-- 1. battle_pass_progress: tracks each user's battle pass level & xp
-- ============================================================
create table if not exists public.battle_pass_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  level integer not null default 1 check (level >= 1 and level <= 500),
  xp integer not null default 0 check (xp >= 0),
  free_track boolean not null default true,
  premium_until date, -- null if not premium, otherwise expiry date
  claimed_milestones jsonb not null default '[]'::jsonb, -- json array of claimed milestone levels
  updated_at timestamptz not null default now(),
  primary key (user_id)
);
create index if not exists battle_pass_progress_user_idx on public.battle_pass_progress (user_id);

-- ============================================================
-- 2. battle_pass_rewards: defines rewards for each level and milestone
-- ============================================================
create table if not exists public.battle_pass_rewards (
  id bigserial primary key,
  level integer not null check (level >= 1 and level <= 500),
  rarity text not null default 'Oddiy' check (rarity in ('Oddiy','Noyob','Epik','Afsonaviy','mythic','limited')),
  type text not null check (type in ('currency','item','xp')),
  amount integer not null default 0,
  item_id integer, -- FK to shop_items for cosmetic rewards
  is_milestone boolean not null default false, -- true if level % 10 = 0
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists battle_pass_rewards_level_idx on public.battle_pass_rewards (level, is_milestone);

-- ============================================================
-- 3. Seed battle pass rewards (levels 1-500, milestones every 10)
--    + Mythic skin at level 500
-- ============================================================

-- Upsert battle pass rewards (idempotent, no DELETE)
-- Levels 1-9 (no milestones)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone) values
(1, 'Oddiy', 'currency', 10, false),
(2, 'Oddiy', 'currency', 10, false),
(3, 'Oddiy', 'currency', 10, false),
(4, 'Oddiy', 'currency', 10, false),
(5, 'Oddiy', 'currency', 10, false),
(6, 'Oddiy', 'currency', 10, false),
(7, 'Oddiy', 'currency', 10, false),
(8, 'Oddiy', 'currency', 10, false),
(9, 'Oddiy', 'currency', 10, false),
-- Level 10 (milestone)
(10, 'Noyob', 'currency', 50, true),
-- Levels 11-19
(11, 'Oddiy', 'currency', 10, false),
(12, 'Oddiy', 'currency', 10, false),
(13, 'Oddiy', 'currency', 10, false),
(14, 'Oddiy', 'currency', 10, false),
(15, 'Noyob', 'currency', 10, false),
(16, 'Oddiy', 'currency', 10, false),
(17, 'Oddiy', 'currency', 10, false),
(18, 'Oddiy', 'currency', 10, false),
(19, 'Oddiy', 'currency', 10, false),
-- Level 20 (milestone)
(20, 'Epik', 'currency', 50, true),
-- Levels 21-29
(21, 'Oddiy', 'currency', 10, false),
(22, 'Oddiy', 'currency', 10, false),
(23, 'Oddiy', 'currency', 10, false),
(24, 'Oddiy', 'currency', 10, false),
(25, 'Epik', 'currency', 10, false),
(26, 'Oddiy', 'currency', 10, false),
(27, 'Oddiy', 'currency', 10, false),
(28, 'Oddiy', 'currency', 10, false),
(29, 'Oddiy', 'currency', 10, false),
-- Level 30 (milestone)
(30, 'Afsonaviy', 'currency', 50, true),
-- Levels 31-39
(31, 'Oddiy', 'currency', 10, false),
(32, 'Oddiy', 'currency', 10, false),
(33, 'Oddiy', 'currency', 10, false),
(34, 'Oddiy', 'currency', 10, false),
(35, 'mythic', 'currency', 10, false),
(36, 'Oddiy', 'currency', 10, false),
(37, 'Oddiy', 'currency', 10, false),
(38, 'Oddiy', 'currency', 10, false),
(39, 'Oddiy', 'currency', 10, false),
-- Level 40 (milestone)
(40, 'mythic', 'currency', 75, true),
-- Levels 41-49
(41, 'Oddiy', 'currency', 10, false),
(42, 'Oddiy', 'currency', 10, false),
(43, 'Oddiy', 'currency', 10, false),
(44, 'Oddiy', 'currency', 10, false),
(45, 'Epik', 'currency', 10, false),
(46, 'Oddiy', 'currency', 10, false),
(47, 'Oddiy', 'currency', 10, false),
(48, 'Oddiy', 'currency', 10, false),
(49, 'Oddiy', 'currency', 10, false),
-- Level 50 (milestone)
(50, 'limited', 'currency', 100, true)
on conflict (level, is_milestone) do update set
  rarity = excluded.rarity,
  type = excluded.type,
  amount = excluded.amount;

-- Levels 51-99 (continuing pattern)
-- Level 51-59: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 10, false
from generate_series(51, 59) as level
on conflict (level, is_milestone) do nothing;

-- Level 60 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (60, 'Epik', 'currency', 50, true)
on conflict do nothing;

-- Levels 61-69: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 10, false
from generate_series(61, 69) as level
on conflict (level, is_milestone) do nothing;

-- Level 70 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (70, 'Afsonaviy', 'currency', 50, true)
on conflict do nothing;

-- Levels 71-79: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 10, false
from generate_series(71, 79) as level
on conflict (level, is_milestone) do nothing;

-- Level 80 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (80, 'mythic', 'currency', 75, true)
on conflict do nothing;

-- Levels 81-89: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 10, false
from generate_series(81, 89) as level
on conflict (level, is_milestone) do nothing;

-- Level 90 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (90, 'limited', 'currency', 100, true)
on conflict do nothing;

-- Levels 91-99: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 10, false
from generate_series(91, 99) as level
on conflict (level, is_milestone) do nothing;

-- Level 100 (milestone) - Mythic skin shards or premium item
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (100, 'mythic', 'item', null, true)
on conflict do nothing;

-- Levels 101-149: Starting the second century with scaled rewards
-- Levels 101-109: Oddiy currency (increased amounts)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 15, false
from generate_series(101, 109) as level
on conflict (level, is_milestone) do nothing;

-- Level 110 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (110, 'Noyob', 'currency', 75, true)
on conflict do nothing;

-- Levels 111-119: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 15, false
from generate_series(111, 119) as level
on conflict (level, is_milestone) do nothing;

-- Level 120 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (120, 'Epik', 'currency', 75, true)
on conflict do nothing;

-- Levels 121-129: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 15, false
from generate_series(121, 129) as level
on conflict (level, is_milestone) do nothing;

-- Level 130 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (130, 'Afsonaviy', 'currency', 75, true)
on conflict do nothing;

-- Levels 131-139: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 15, false
from generate_series(131, 139) as level
on conflict (level, is_milestone) do nothing;

-- Level 140 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (140, 'mythic', 'currency', 100, true)
on conflict do nothing;

-- Levels 141-149: Oddiy currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 15, false
from generate_series(141, 149) as level
on conflict (level, is_milestone) do nothing;

-- Level 150 (milestone) - premium reward
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (150, 'limited', 'item', null, true)
on conflict do nothing;

-- Levels 151-199: Third section with increased rewards
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, case when level % 10 = 0 then
  case when (level/10)::int % 2 = 1 then 'Noyob' else 'Epik' end
  else 'Oddiy' end::text, 'currency'::text, 20, false
from generate_series(151, 199) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 160, 170, 180, 190
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (160, 'Noyob', 'currency', 100, true),
(170, 'Epik', 'currency', 100, true),
(180, 'Afsonaviy', 'currency', 100, true),
(190, 'mythic', 'currency', 100, true)
on conflict (level, is_milestone) do nothing;

-- Levels 191-199: Oddiy
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level, 'Oddiy'::text, 'currency'::text, 20, false
from generate_series(191, 199) as level
on conflict (level, is_milestone) do nothing;

-- Level 200 (milestone)
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (200, 'limited', 'item', null, true)
on conflict do nothing;

-- Levels 201-249: Fourth section
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'mythic' else 'Afsonaviy' end
    else 'Oddiy'
  end,
  'currency', 25, false
from generate_series(201, 249) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 210, 220, 230, 240
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (210, 'mythic', 'currency', 125, true),
(220, 'limited', 'currency', 125, true),
(230, 'mythic', 'currency', 125, true),
(240, 'limited', 'currency', 125, true)
on conflict (level, is_milestone) do nothing;

-- Levels 251-299
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'limited' else 'mythic' end
    else 'Oddiy'
  end,
  'currency', 25, false
from generate_series(251, 299) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 260, 270, 280, 290
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (260, 'limited', 'currency', 150, true),
(270, 'mythic', 'currency', 150, true),
(280, 'limited', 'currency', 150, true),
(290, 'mythic', 'currency', 150, true)
on conflict (level, is_milestone) do nothing;

-- Levels 300-349: Fifth section with higher currency
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'limited' else 'mythic' end
    else 'Oddiy'
  end,
  'currency', 30, false
from generate_series(300, 349) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 310, 320, 330, 340
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (310, 'limited', 'currency', 175, true),
(320, 'mythic', 'currency', 175, true),
(330, 'limited', 'currency', 175, true),
(340, 'mythic', 'currency', 175, true)
on conflict (level, is_milestone) do nothing;

-- Levels 350-399: Sixth section
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'mythic' else 'limited' end
    else 'Oddiy'
  end,
  'currency', 35, false
from generate_series(350, 399) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 360, 370, 380, 390
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (360, 'mythic', 'currency', 200, true),
(370, 'limited', 'currency', 200, true),
(380, 'mythic', 'currency', 200, true),
(390, 'limited', 'currency', 200, true)
on conflict (level, is_milestone) do nothing;

-- Levels 400-449: Seventh section
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'limited' else 'mythic' end
    else 'Oddiy'
  end,
  'currency', 40, false
from generate_series(400, 449) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 410, 420, 430, 440
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (410, 'limited', 'currency', 225, true),
(420, 'mythic', 'currency', 225, true),
(430, 'limited', 'currency', 225, true),
(440, 'mythic', 'currency', 225, true)
on conflict (level, is_milestone) do nothing;

-- Levels 450-499: Eighth section
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
select level,
  case
    when level % 10 = 0 then
      case when (level/10)::int % 2 = 1 then 'mythic' else 'limited' end
    else 'Oddiy'
  end,
  'currency', 50, false
from generate_series(450, 499) as level
on conflict (level, is_milestone) do nothing;

-- Milestones at 460, 470, 480, 490
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (460, 'mythic', 'currency', 250, true),
(470, 'limited', 'currency', 250, true),
(480, 'mythic', 'currency', 250, true),
(490, 'limited', 'currency', 250, true)
on conflict (level, is_milestone) do nothing;

-- ============================================================
-- 4. Final milestone: Mythic skin at level 500
-- ============================================================
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone) values
(500, 'mythic', 'item', 12, true) -- item_id 12 is the mythic skin
on conflict (level, is_milestone) do update set
  rarity = excluded.rarity,
  type = excluded.type,
  amount = excluded.amount;

-- Ensure row exists for level 500 even if no conflict
insert into public.battle_pass_rewards (level, rarity, type, amount, is_milestone)
values (500, 'mythic', 'item', 12, true)
on conflict do nothing;

-- ============================================================
-- 4. add_battle_pass_xp() RPC - adds XP to battle pass
-- ============================================================
create or replace function public.add_battle_pass_xp(p_xp_gain integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_bp public.battle_pass_progress%rowtype;
  v_new_xp integer;
  v_level integer;
  v_new_level integer;
  v_milestone integer;
  v_reward public.battle_pass_rewards%rowtype;
  v_rewards jsonb := '[]'::jsonb;
  v_gained_currency integer := 0;
  v_gained_item integer := null; -- item_id
  v_leveled_up boolean := false;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;

  select * into v_bp from public.battle_pass_progress where user_id = v_id;
  if not found then
    insert into public.battle_pass_progress (user_id, level, xp, free_track)
    values (v_id, 1, 0, true);
    select * into v_bp from public.battle_pass_progress where user_id = v_id;
  end if;

  v_new_xp := v_bp.xp + p_xp_gain;
  v_level := v_bp.level;

  -- Process level ups while we have enough xp for next level
  -- XP needed for level L: 100 * L (from level 1 start at 0)
  loop
    -- Check if we've reached level 500 (max)
    if v_level >= 500 then
      v_bp.level := 500;
      v_bp.xp := least(v_new_xp, 999999); -- cap at max
      exit;
    end if;

    -- Required XP to reach this level from level 1: 100 * v_level
    declare
      v_required_xp integer;
    begin
      v_required_xp := 100 * v_level;

      if v_new_xp >= v_required_xp then
        v_new_level := v_level + 1;
        -- Carry over excess XP
        v_new_xp := v_new_xp - v_required_xp;
        v_bp.xp := v_new_xp;
        v_bp.level := v_new_level;

        -- Check for milestone reward (every 10 levels)
        if v_new_level % 10 = 0 then
          v_milestone := v_new_level;
          select * into v_reward from public.battle_pass_rewards where level = v_milestone and is_milestone = true limit 1;
          if v_reward is not null then
            -- Check if already claimed (using claimed_milestones jsonb)
            if not (v_bp.claimed_milestones ?| array[v_milestone]) then
              -- Award reward
              if v_reward.type = 'currency' then
                perform public.award_currency(v_id, v_reward.amount, 'battle_pass', v_milestone::text);
                v_gained_currency := v_gained_currency + v_reward.amount;
              elsif v_reward.type = 'item' and v_reward.item_id is not null then
                insert into public.user_items (user_id, item_id) values (v_id, v_reward.item_id) on conflict do nothing;
                v_gained_item := v_reward.item_id;
              end if;
              -- Mark milestone as claimed by appending to array
              v_bp.claimed_milestones := v_bp.claimed_milestones || jsonb_build_array(v_milestone);
            end if;
          end if;
        end if;

        v_leveled_up := true;
        -- Continue loop for potential multiple level-ups
        v_level := v_new_level;
      else
        exit; -- Not enough XP for next level
      end if;
    end;
  end loop;

  update public.battle_pass_progress set level = v_bp.level, xp = v_bp.xp, claimed_milestones = v_bp.claimed_milestones, updated_at = now() where user_id = v_id;

  -- Also update profile xp if battle pass gives permanent buffs (not in this design)
  -- Profile XP is separate from battle pass XP

  return jsonb_build_object(
    'ok', true,
    'leveled_up', v_leveled_up,
    'new_level', case when v_leveled_up then v_bp.level else v_level end,
    'xp_gained', p_xp_gain,
    'currency_gained', v_gained_currency,
    'item_unlocked', case when v_gained_item is not null then v_gained_item else null end
  );
end;
$$;
grant execute on function public.add_battle_pass_xp(integer) to authenticated;

-- ============================================================
-- 5. Grant permissions on new tables
-- ============================================================
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Grant battle_pass_progress read access to authenticated users (for UI display)
grant select on public.battle_pass_progress to authenticated;
grant select on public.battle_pass_rewards to authenticated;