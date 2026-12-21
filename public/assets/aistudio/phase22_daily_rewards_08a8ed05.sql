-- ============================================================
-- PUSHUP LEGENDS - Phase 22: Daily Rewards System
-- Daily login streak, milestone rewards, coin system
-- Idempotent. Safe to run.
-- ============================================================

-- 1. Daily login rewards configuration
create table if not exists public.daily_reward_config (
  day_number integer primary key check (day_number between 1 and 365),
  reward_type text not null check (reward_type in ('currency', 'item', 'xp')),
  reward_amount integer not null check (reward_amount >= 0),
  reward_item_id integer, -- for item rewards
  is_milestone boolean not null default false,
  milestone_name text,
  created_at timestamptz not null default now()
);

-- 2. User daily login tracking
create table if not exists public.user_daily_login (
  user_id uuid not null references public.profiles(id) on delete cascade,
  login_date date not null default current_date,
  streak_day integer not null default 1 check (streak_day >= 1),
  claimed boolean not null default false,
  claimed_at timestamptz,
  primary key (user_id, login_date)
);
create index if not exists user_daily_login_user_idx on public.user_daily_login (user_id);

-- 3. User claimed milestones (separate from daily login for tracking)
create table if not exists public.user_claimed_milestones (
  user_id uuid not null references public.profiles(id) on delete cascade,
  milestone_day integer not null check (milestone_day > 0),
  claimed_at timestamptz not null default now(),
  primary key (user_id, milestone_day)
);

-- Enable RLS
alter table public.daily_reward_config enable row level security;
alter table public.user_daily_login enable row level security;
alter table public.user_claimed_milestones enable row level security;

-- RLS policies
drop policy if exists "daily_reward_config_read" on public.daily_reward_config;
create policy "daily_reward_config_read" on public.daily_reward_config
  for select to anon, authenticated using (true);

drop policy if exists "user_daily_login_select_own" on public.user_daily_login;
create policy "user_daily_login_select_own" on public.user_daily_login
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "user_daily_login_insert_own" on public.user_daily_login;
create policy "user_daily_login_insert_own" on public.user_daily_login
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "user_daily_login_update_own" on public.user_daily_login;
create policy "user_daily_login_update_own" on public.user_daily_login
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "user_claimed_milestones_select_own" on public.user_claimed_milestones;
create policy "user_claimed_milestones_select_own" on public.user_claimed_milestones
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "user_claimed_milestones_insert_own" on public.user_claimed_milestones;
create policy "user_claimed_milestones_insert_own" on public.user_claimed_milestones
  for insert to authenticated with check (user_id = auth.uid());

-- Grant permissions
revoke all on public.daily_reward_config from anon, authenticated;
grant select on public.daily_reward_config to anon, authenticated;

revoke all on public.user_daily_login from anon, authenticated;
grant select, insert, update on public.user_daily_login to authenticated;

revoke all on public.user_claimed_milestones from anon, authenticated;
grant select, insert on public.user_claimed_milestones to authenticated;

-- ============================================================
-- Seed daily reward configuration (idempotent)
-- Standard daily rewards + milestones at days 7, 14, 30, 60, 90, 180, 365
-- ============================================================
insert into public.daily_reward_config (day_number, reward_type, reward_amount, reward_item_id, is_milestone, milestone_name) values
-- Days 1-6: standard small rewards
(1, 'currency', 10, null, false, null),
(2, 'currency', 15, null, false, null),
(3, 'currency', 20, null, false, null),
(4, 'currency', 25, null, false, null),
(5, 'currency', 30, null, false, null),
(6, 'currency', 35, null, false, null),
-- Day 7: first weekly milestone
(7, 'currency', 100, null, true, 'Haftalik Milestone'),
-- Days 8-13
(8, 'currency', 15, null, false, null),
(9, 'currency', 20, null, false, null),
(10, 'currency', 25, null, false, null),
(11, 'currency', 30, null, false, null),
(12, 'currency', 35, null, false, null),
(13, 'currency', 40, null, false, null),
-- Day 14: 2-week milestone
(14, 'currency', 200, null, true, '2 Haftalik Milestone'),
-- Days 15-29
(15, 'currency', 20, null, false, null),
(16, 'currency', 25, null, false, null),
(17, 'currency', 30, null, false, null),
(18, 'currency', 35, null, false, null),
(19, 'currency', 40, null, false, null),
(20, 'currency', 45, null, false, null),
(21, 'currency', 50, null, false, null),
(22, 'currency', 55, null, false, null),
(23, 'currency', 60, null, false, null),
(24, 'currency', 65, null, false, null),
(25, 'currency', 70, null, false, null),
(26, 'currency', 75, null, false, null),
(27, 'currency', 80, null, false, null),
(28, 'currency', 85, null, false, null),
(29, 'currency', 90, null, false, null),
-- Day 30: monthly milestone
(30, 'currency', 500, null, true, 'Oylik Milestone'),
-- Days 31-59
(31, 'currency', 30, null, false, null),
(32, 'currency', 35, null, false, null),
(33, 'currency', 40, null, false, null),
(34, 'currency', 45, null, false, null),
(35, 'currency', 50, null, false, null),
(36, 'currency', 55, null, false, null),
(37, 'currency', 60, null, false, null),
(38, 'currency', 65, null, false, null),
(39, 'currency', 70, null, false, null),
(40, 'currency', 75, null, false, null),
(41, 'currency', 80, null, false, null),
(42, 'currency', 85, null, false, null),
(43, 'currency', 90, null, false, null),
(44, 'currency', 95, null, false, null),
(45, 'currency', 100, null, false, null),
(46, 'currency', 105, null, false, null),
(47, 'currency', 110, null, false, null),
(48, 'currency', 115, null, false, null),
(49, 'currency', 120, null, false, null),
(50, 'currency', 125, null, false, null),
(51, 'currency', 130, null, false, null),
(52, 'currency', 135, null, false, null),
(53, 'currency', 140, null, false, null),
(54, 'currency', 145, null, false, null),
(55, 'currency', 150, null, false, null),
(56, 'currency', 155, null, false, null),
(57, 'currency', 160, null, false, null),
(58, 'currency', 165, null, false, null),
(59, 'currency', 170, null, false, null),
-- Day 60: 2-month milestone
(60, 'currency', 1000, null, true, '2 Oylik Milestone'),
-- Days 61-89
(61, 'currency', 50, null, false, null),
(62, 'currency', 55, null, false, null),
(63, 'currency', 60, null, false, null),
(64, 'currency', 65, null, false, null),
(65, 'currency', 70, null, false, null),
(66, 'currency', 75, null, false, null),
(67, 'currency', 80, null, false, null),
(68, 'currency', 85, null, false, null),
(69, 'currency', 90, null, false, null),
(70, 'currency', 95, null, false, null),
(71, 'currency', 100, null, false, null),
(72, 'currency', 105, null, false, null),
(73, 'currency', 110, null, false, null),
(74, 'currency', 115, null, false, null),
(75, 'currency', 120, null, false, null),
(76, 'currency', 125, null, false, null),
(77, 'currency', 130, null, false, null),
(78, 'currency', 135, null, false, null),
(79, 'currency', 140, null, false, null),
(80, 'currency', 145, null, false, null),
(81, 'currency', 150, null, false, null),
(82, 'currency', 155, null, false, null),
(83, 'currency', 160, null, false, null),
(84, 'currency', 165, null, false, null),
(85, 'currency', 170, null, false, null),
(86, 'currency', 175, null, false, null),
(87, 'currency', 180, null, false, null),
(88, 'currency', 185, null, false, null),
(89, 'currency', 190, null, false, null),
-- Day 90: quarterly milestone
(90, 'currency', 2000, null, true, 'Chetvertalik Milestone'),
-- Days 91-179 (simplified, just currency increasing)
(91, 'currency', 100, null, false, null),
(92, 'currency', 105, null, false, null),
(93, 'currency', 110, null, false, null),
(94, 'currency', 115, null, false, null),
(95, 'currency', 120, null, false, null),
(96, 'currency', 125, null, false, null),
(97, 'currency', 130, null, false, null),
(98, 'currency', 135, null, false, null),
(99, 'currency', 140, null, false, null),
(100, 'currency', 145, null, false, null),
(101, 'currency', 150, null, false, null),
(102, 'currency', 155, null, false, null),
(103, 'currency', 160, null, false, null),
(104, 'currency', 155, null, false, null),
(105, 'currency', 160, null, false, null),
(106, 'currency', 165, null, false, null),
(107, 'currency', 170, null, false, null),
(108, 'currency', 175, null, false, null),
(109, 'currency', 180, null, false, null),
(110, 'currency', 185, null, false, null),
(111, 'currency', 190, null, false, null),
(112, 'currency', 195, null, false, null),
(113, 'currency', 200, null, false, null),
(114, 'currency', 205, null, false, null),
(115, 'currency', 210, null, false, null),
(116, 'currency', 215, null, false, null),
(117, 'currency', 220, null, false, null),
(118, 'currency', 225, null, false, null),
(119, 'currency', 230, null, false, null),
(120, 'currency', 235, null, false, null),
(121, 'currency', 240, null, false, null),
(122, 'currency', 245, null, false, null),
(123, 'currency', 250, null, false, null),
(124, 'currency', 255, null, false, null),
(125, 'currency', 260, null, false, null),
(126, 'currency', 265, null, false, null),
(127, 'currency', 270, null, false, null),
(128, 'currency', 275, null, false, null),
(129, 'currency', 280, null, false, null),
(130, 'currency', 285, null, false, null),
(131, 'currency', 290, null, false, null),
(132, 'currency', 295, null, false, null),
(133, 'currency', 300, null, false, null),
(134, 'currency', 305, null, false, null),
(135, 'currency', 310, null, false, null),
(136, 'currency', 315, null, false, null),
(137, 'currency', 320, null, false, null),
(138, 'currency', 325, null, false, null),
(139, 'currency', 330, null, false, null),
(140, 'currency', 335, null, false, null),
(141, 'currency', 340, null, false, null),
(142, 'currency', 345, null, false, null),
(143, 'currency', 350, null, false, null),
(144, 'currency', 355, null, false, null),
(145, 'currency', 360, null, false, null),
(146, 'currency', 365, null, false, null),
(147, 'currency', 370, null, false, null),
(148, 'currency', 375, null, false, null),
(149, 'currency', 380, null, false, null),
(150, 'currency', 385, null, false, null),
(151, 'currency', 390, null, false, null),
(152, 'currency', 395, null, false, null),
(153, 'currency', 400, null, false, null),
(154, 'currency', 405, null, false, null),
(155, 'currency', 410, null, false, null),
(156, 'currency', 415, null, false, null),
(157, 'currency', 420, null, false, null),
(158, 'currency', 425, null, false, null),
(159, 'currency', 430, null, false, null),
(160, 'currency', 435, null, false, null),
(161, 'currency', 440, null, false, null),
(162, 'currency', 445, null, false, null),
(163, 'currency', 450, null, false, null),
(164, 'currency', 455, null, false, null),
(165, 'currency', 460, null, false, null),
(166, 'currency', 465, null, false, null),
(167, 'currency', 470, null, false, null),
(168, 'currency', 475, null, false, null),
(169, 'currency', 480, null, false, null),
(170, 'currency', 485, null, false, null),
(171, 'currency', 490, null, false, null),
(172, 'currency', 495, null, false, null),
(173, 'currency', 500, null, false, null),
(174, 'currency', 505, null, false, null),
(175, 'currency', 510, null, false, null),
(176, 'currency', 515, null, false, null),
(177, 'currency', 520, null, false, null),
(178, 'currency', 525, null, false, null),
(179, 'currency', 530, null, false, null),
-- Day 180: half-year milestone
(180, 'currency', 5000, null, true, 'Yarim Yillik Milestone'),
-- Days 181-364 (simplified)
(181, 'currency', 200, null, false, null),
(182, 'currency', 210, null, false, null),
(183, 'currency', 220, null, false, null),
(184, 'currency', 230, null, false, null),
(185, 'currency', 240, null, false, null),
(186, 'currency', 250, null, false, null),
(187, 'currency', 260, null, false, null),
(188, 'currency', 270, null, false, null),
(189, 'currency', 280, null, false, null),
(190, 'currency', 290, null, false, null),
(191, 'currency', 300, null, false, null),
(192, 'currency', 310, null, false, null),
(193, 'currency', 320, null, false, null),
(194, 'currency', 330, null, false, null),
(195, 'currency', 340, null, false, null),
(196, 'currency', 350, null, false, null),
(197, 'currency', 360, null, false, null),
(198, 'currency', 370, null, false, null),
(199, 'currency', 380, null, false, null),
(200, 'currency', 390, null, false, null),
(201, 'currency', 400, null, false, null),
(202, 'currency', 410, null, false, null),
(203, 'currency', 420, null, false, null),
(204, 'currency', 430, null, false, null),
(205, 'currency', 440, null, false, null),
(206, 'currency', 450, null, false, null),
(207, 'currency', 460, null, false, null),
(208, 'currency', 470, null, false, null),
(209, 'currency', 480, null, false, null),
(210, 'currency', 490, null, false, null),
(211, 'currency', 500, null, false, null),
(212, 'currency', 510, null, false, null),
(213, 'currency', 520, null, false, null),
(214, 'currency', 530, null, false, null),
(215, 'currency', 540, null, false, null),
(216, 'currency', 550, null, false, null),
(217, 'currency', 560, null, false, null),
(218, 'currency', 570, null, false, null),
(219, 'currency', 580, null, false, null),
(220, 'currency', 590, null, false, null),
(221, 'currency', 600, null, false, null),
(222, 'currency', 610, null, false, null),
(223, 'currency', 620, null, false, null),
(224, 'currency', 630, null, false, null),
(225, 'currency', 640, null, false, null),
(226, 'currency', 650, null, false, null),
(227, 'currency', 660, null, false, null),
(228, 'currency', 670, null, false, null),
(229, 'currency', 680, null, false, null),
(230, 'currency', 690, null, false, null),
(231, 'currency', 700, null, false, null),
(232, 'currency', 710, null, false, null),
(233, 'currency', 720, null, false, null),
(234, 'currency', 730, null, false, null),
(235, 'currency', 740, null, false, null),
(236, 'currency', 750, null, false, null),
(237, 'currency', 760, null, false, null),
(238, 'currency', 770, null, false, null),
(239, 'currency', 780, null, false, null),
(240, 'currency', 790, null, false, null),
(241, 'currency', 800, null, false, null),
(242, 'currency', 810, null, false, null),
(243, 'currency', 820, null, false, null),
(244, 'currency', 830, null, false, null),
(245, 'currency', 840, null, false, null),
(246, 'currency', 850, null, false, null),
(247, 'currency', 860, null, false, null),
(248, 'currency', 870, null, false, null),
(249, 'currency', 880, null, false, null),
(250, 'currency', 890, null, false, null),
(251, 'currency', 900, null, false, null),
(252, 'currency', 910, null, false, null),
(253, 'currency', 920, null, false, null),
(254, 'currency', 930, null, false, null),
(255, 'currency', 940, null, false, null),
(256, 'currency', 950, null, false, null),
(257, 'currency', 960, null, false, null),
(258, 'currency', 970, null, false, null),
(259, 'currency', 980, null, false, null),
(260, 'currency', 990, null, false, null),
(261, 'currency', 1000, null, false, null),
(262, 'currency', 1010, null, false, null),
(263, 'currency', 1020, null, false, null),
(264, 'currency', 1030, null, false, null),
(265, 'currency', 1040, null, false, null),
(266, 'currency', 1050, null, false, null),
(267, 'currency', 1060, null, false, null),
(268, 'currency', 1070, null, false, null),
(269, 'currency', 1080, null, false, null),
(270, 'currency', 1090, null, false, null),
(271, 'currency', 1100, null, false, null),
(272, 'currency', 1110, null, false, null),
(273, 'currency', 1120, null, false, null),
(274, 'currency', 1130, null, false, null),
(275, 'currency', 1140, null, false, null),
(276, 'currency', 1150, null, false, null),
(277, 'currency', 1160, null, false, null),
(278, 'currency', 1170, null, false, null),
(279, 'currency', 1180, null, false, null),
(280, 'currency', 1190, null, false, null),
(281, 'currency', 1200, null, false, null),
(282, 'currency', 1210, null, false, null),
(283, 'currency', 1220, null, false, null),
(284, 'currency', 1230, null, false, null),
(285, 'currency', 1240, null, false, null),
(286, 'currency', 1250, null, false, null),
(287, 'currency', 1260, null, false, null),
(288, 'currency', 1270, null, false, null),
(289, 'currency', 1280, null, false, null),
(290, 'currency', 1290, null, false, null),
(291, 'currency', 1300, null, false, null),
(292, 'currency', 1310, null, false, null),
(293, 'currency', 1320, null, false, null),
(294, 'currency', 1330, null, false, null),
(295, 'currency', 1340, null, false, null),
(296, 'currency', 1350, null, false, null),
(297, 'currency', 1360, null, false, null),
(298, 'currency', 1370, null, false, null),
(299, 'currency', 1380, null, false, null),
(300, 'currency', 1390, null, false, null),
(301, 'currency', 1400, null, false, null),
(302, 'currency', 1410, null, false, null),
(303, 'currency', 1420, null, false, null),
(304, 'currency', 1430, null, false, null),
(305, 'currency', 1440, null, false, null),
(306, 'currency', 1450, null, false, null),
(307, 'currency', 1460, null, false, null),
(308, 'currency', 1470, null, false, null),
(309, 'currency', 1480, null, false, null),
(310, 'currency', 1490, null, false, null),
(311, 'currency', 1500, null, false, null),
(312, 'currency', 1510, null, false, null),
(313, 'currency', 1520, null, false, null),
(314, 'currency', 1530, null, false, null),
(315, 'currency', 1540, null, false, null),
(316, 'currency', 1550, null, false, null),
(317, 'currency', 1560, null, false, null),
(318, 'currency', 1570, null, false, null),
(319, 'currency', 1580, null, false, null),
(320, 'currency', 1590, null, false, null),
(321, 'currency', 1600, null, false, null),
(322, 'currency', 1610, null, false, null),
(323, 'currency', 1620, null, false, null),
(324, 'currency', 1630, null, false, null),
(325, 'currency', 1640, null, false, null),
(326, 'currency', 1650, null, false, null),
(327, 'currency', 1660, null, false, null),
(328, 'currency', 1670, null, false, null),
(329, 'currency', 1680, null, false, null),
(330, 'currency', 1690, null, false, null),
(331, 'currency', 1700, null, false, null),
(332, 'currency', 1710, null, false, null),
(333, 'currency', 1720, null, false, null),
(334, 'currency', 1730, null, false, null),
(335, 'currency', 1740, null, false, null),
(336, 'currency', 1750, null, false, null),
(337, 'currency', 1760, null, false, null),
(338, 'currency', 1770, null, false, null),
(339, 'currency', 1780, null, false, null),
(340, 'currency', 1790, null, false, null),
(341, 'currency', 1800, null, false, null),
(342, 'currency', 1810, null, false, null),
(343, 'currency', 1820, null, false, null),
(344, 'currency', 1830, null, false, null),
(345, 'currency', 1840, null, false, null),
(346, 'currency', 1850, null, false, null),
(347, 'currency', 1860, null, false, null),
(348, 'currency', 1870, null, false, null),
(349, 'currency', 1880, null, false, null),
(350, 'currency', 1890, null, false, null),
(351, 'currency', 1900, null, false, null),
(352, 'currency', 1910, null, false, null),
(353, 'currency', 1920, null, false, null),
(354, 'currency', 1930, null, false, null),
(355, 'currency', 1940, null, false, null),
(356, 'currency', 1950, null, false, null),
(357, 'currency', 1960, null, false, null),
(358, 'currency', 1970, null, false, null),
(359, 'currency', 1980, null, false, null),
(360, 'currency', 1990, null, false, null),
(361, 'currency', 2000, null, false, null),
(362, 'currency', 2010, null, false, null),
(363, 'currency', 2020, null, false, null),
(364, 'currency', 2030, null, false, null),
-- Day 365: yearly milestone - Mythic reward
(365, 'currency', 10000, null, true, 'Yillik Milestone - Mythic')
on conflict (day_number) do update set
  reward_type = excluded.reward_type,
  reward_amount = excluded.reward_amount,
  reward_item_id = excluded.reward_item_id,
  is_milestone = excluded.is_milestone,
  milestone_name = excluded.milestone_name;


-- ============================================================
-- RPC: claim_daily_login_reward()
-- Handles daily login streak, rewards, milestones
-- Returns: { success, streak_day, reward, is_milestone, milestone_name, next_milestone_day }
-- ============================================================
create or replace function public.claim_daily_login_reward()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := current_date;
  v_yesterday date := current_date - 1;
  v_login public.user_daily_login%rowtype;
  v_prev_login public.user_daily_login%rowtype;
  v_config public.daily_reward_config%rowtype;
  v_streak_day integer := 1;
  v_reward_amount integer;
  v_is_milestone boolean := false;
  v_milestone_name text;
  v_next_milestone_day integer;
  v_ref_id text;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Get or create today's login record
  select * into v_login from public.user_daily_login
  where user_id = v_id and login_date = v_today;

  if found and v_login.claimed then
    raise exception 'already_claimed';
  end if;

  -- Get yesterday's login to determine streak
  select * into v_prev_login from public.user_daily_login
  where user_id = v_id and login_date = v_yesterday;

  if found then
    v_streak_day := v_prev_login.streak_day + 1;
  else
    -- Check if there was a login before yesterday (streak broken)
    select max(streak_day) into v_streak_day from public.user_daily_login
    where user_id = v_id and login_date < v_yesterday;
    if v_streak_day is null then
      v_streak_day := 1;
    else
      v_streak_day := 1; -- streak broken, reset to 1
    end if;
  end if;

  -- Cap streak day at max config day (365)
  if v_streak_day > 365 then
    v_streak_day := 365;
  end if;

  -- Get reward config for this streak day
  select * into v_config from public.daily_reward_config
  where day_number = v_streak_day;

  if not found then
    -- Fallback: default small reward
    v_reward_amount := 10;
    v_is_milestone := false;
    v_milestone_name := null;
  else
    v_reward_amount := v_config.reward_amount;
    v_is_milestone := v_config.is_milestone;
    v_milestone_name := v_config.milestone_name;
  end if;

  -- Award currency via wallet_ledger (idempotent)
  v_ref_id := 'daily_login_' || v_id::text || '_' || v_today::text;
  insert into public.wallet_ledger (user_id, delta, reason, ref_id)
  values (v_id, v_reward_amount, 'daily_login', v_ref_id)
  on conflict do nothing;

  update public.wallets
  set balance = balance + v_reward_amount,
      total_earned = total_earned + v_reward_amount,
      updated_at = now()
  where user_id = v_id;

  -- If milestone, record it
  if v_is_milestone then
    insert into public.user_claimed_milestones (user_id, milestone_day)
    values (v_id, v_streak_day)
    on conflict do nothing;
  end if;

  -- Update or insert today's login record
  if found then
    update public.user_daily_login
    set streak_day = v_streak_day,
        claimed = true,
        claimed_at = now()
    where user_id = v_id and login_date = v_today;
  else
    insert into public.user_daily_login (user_id, login_date, streak_day, claimed, claimed_at)
    values (v_id, v_today, v_streak_day, true, now());
  end if;

  -- Update profile streak (for leaderboard/display)
  update public.profiles
  set streak = v_streak_day,
      best_streak = greatest(best_streak, v_streak_day),
      last_active_date = v_today
  where id = v_id;

  -- Find next milestone day
  select min(day_number) into v_next_milestone_day
  from public.daily_reward_config
  where day_number > v_streak_day and is_milestone = true;

  return jsonb_build_object(
    'success', true,
    'streak_day', v_streak_day,
    'reward_amount', v_reward_amount,
    'is_milestone', v_is_milestone,
    'milestone_name', v_milestone_name,
    'next_milestone_day', v_next_milestone_day
  );
end;
$$;

revoke execute on function public.claim_daily_login_reward() from public, anon;
grant execute on function public.claim_daily_login_reward() to authenticated;


-- ============================================================
-- RPC: get_daily_login_status()
-- Returns current streak, today's claim status, next rewards, milestones
-- ============================================================
create or replace function public.get_daily_login_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := current_date;
  v_login public.user_daily_login%rowtype;
  v_streak_day integer := 0;
  v_claimed_today boolean := false;
  v_next_rewards jsonb := '[]'::jsonb;
  v_milestones jsonb := '[]'::jsonb;
  v_config public.daily_reward_config%rowtype;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  -- Get today's login
  select * into v_login from public.user_daily_login
  where user_id = v_id and login_date = v_today;

  if found then
    v_streak_day := v_login.streak_day;
    v_claimed_today := v_login.claimed;
  else
    -- Get latest streak from profile
    select streak into v_streak_day from public.profiles where id = v_id;
    if v_streak_day is null then v_streak_day := 0; end if;
  end if;

  -- Get next 7 days of rewards preview
  select jsonb_agg(jsonb_build_object(
    'day', d.day_number,
    'amount', d.reward_amount,
    'is_milestone', d.is_milestone,
    'milestone_name', d.milestone_name
  ) order by d.day_number) into v_next_rewards
  from public.daily_reward_config d
  where d.day_number > v_streak_day and d.day_number <= v_streak_day + 7;

  -- Get all milestones with claim status
  select jsonb_agg(jsonb_build_object(
    'day', d.day_number,
    'amount', d.reward_amount,
    'milestone_name', d.milestone_name,
    'claimed', coalesce(c.claimed, false)
  ) order by d.day_number) into v_milestones
  from public.daily_reward_config d
  left join (
    select milestone_day, true as claimed
    from public.user_claimed_milestones
    where user_id = v_id
  ) c on c.milestone_day = d.day_number
  where d.is_milestone = true;

  return jsonb_build_object(
    'streak_day', v_streak_day,
    'claimed_today', v_claimed_today,
    'next_rewards', v_next_rewards,
    'milestones', v_milestones
  );
end;
$$;

revoke execute on function public.get_daily_login_status() from public, anon;
grant execute on function public.get_daily_login_status() to authenticated;