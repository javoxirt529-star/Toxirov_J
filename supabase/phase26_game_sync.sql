-- =====================================================================
-- PUSHUP LEGENDS — Phase 26: Full Backend <-> Frontend Game Sync
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER:
--   phase23_hotfix_security.sql
--   phase24_core_economy_treasury.sql
--   phase25_payment_ledger.sql
--
-- Zero existing users, balances, items, or history are deleted.
-- What this syncs:
--   1. get_level(xp) raised from 50 -> 100 (matches MAX_LEVEL = 100)
--   2. bosses table expanded & upserted with all 50 bosses across 5 realms
--   3. get_leaderboard(period) returning full rows for 'all' | 'week' | 'day'
--   4. get_battle_pass_state() RPC (missing on live DB)
--   5. get_daily_login_status() fixed to use UTC + bonus_streak (not workout streak)
--   6. Duels full sync + double-entry escrow locking (locked_balance & escrow_pool)
-- =====================================================================

-- =====================================================================
-- 1. RAISE LEVEL CAP 50 -> 100 (exact same formula as src/levels.ts)
-- =====================================================================
create or replace function public.get_level(xp_in integer)
returns integer
language sql
immutable
as $$
  select least(100, greatest(1, floor((-75 + sqrt(5625 + 100.0 * greatest(xp_in, 0))) / 50)::integer + 1));
$$;
revoke execute on function public.get_level(integer) from public, anon;
grant execute on function public.get_level(integer) to authenticated;

-- =====================================================================
-- 2. EXPAND & SYNC public.bosses (5 REALMS × 10 BOSSES = 50 BOSSES)
-- =====================================================================
alter table public.bosses
  add column if not exists difficulty text not null default 'Oson',
  add column if not exists lore text not null default '',
  add column if not exists time_limit_seconds integer not null default 90,
  add column if not exists reward integer not null default 0,
  add column if not exists realm_id integer not null default 1,
  add column if not exists stage integer not null default 1,
  add column if not exists title text not null default '',
  add column if not exists art_key text not null default 'shadow',
  add column if not exists is_realm_boss boolean not null default false;

-- Safely widen unlock_level CHECK constraint from 1..50 to 1..100
alter table public.bosses drop constraint if exists bosses_unlock_level_check;
alter table public.bosses
  add constraint bosses_unlock_level_check check (unlock_level between 1 and 100);

alter table public.bosses drop constraint if exists bosses_difficulty_check;
alter table public.bosses
  add constraint bosses_difficulty_check check (
    difficulty in ('Oson', 'O''rta', 'Qiyin', 'Ekstremal', 'Afsona')
  );

alter table public.bosses drop constraint if exists bosses_realm_stage_check;
alter table public.bosses
  add constraint bosses_realm_stage_check check (
    realm_id between 1 and 5 and stage between 1 and 10
  );

insert into public.bosses (
  id, name, title, hp, xp, unlock_level, emoji, difficulty, lore,
  time_limit_seconds, reward, realm_id, stage, art_key, is_realm_boss
) values
  -- REALM 1: KUL VODIYSI (1–10)
  (1,  'KUL SOYASI',         'Darvoza Qo''riqchisi',           10,  120,   1, '🌑', 'Oson',      'Vodiyning kirishida turgan ilk soya. Tez boshlab ritmni ushla!', 90, 10, 1, 1, 'shadow', false),
  (13, 'ZANJIRLI LICH',      'Yashil Olov Ritsari',            13,  150,   2, '💀', 'Oson',      'Qadimiy zindondan tirilgan suyak jangchi. Har bir zarba uning zanjirini uzadi.', 88, 12, 1, 2, 'bone', false),
  (2,  'MAGMA SHIR',         'Vulqon Yirtqichi',               16,  180,   3, '🦁', 'Oson',      'Tosh yolidan lava tomchilayotgan yirtqich. To''xtamasdan bosim ber!', 85, 14, 1, 3, 'beast', false),
  (14, 'QONLI GLADIATOR',    'Arena Chempioni',                19,  210,   4, '⚔️', 'Oson',      'Shoxli dubulg''a ortida shafqatsiz tajriba yashiringan. Kombo qil!', 82, 16, 1, 4, 'warlord', false),
  (3,  'TEMIR KOLOSS',       'Po''lat Qo''rg''on',             24,  270,   5, '🗿', 'O''rta',    'Og''ir zirhli ulkan dev. Kritik zarbalar uning qalqonini parchalaydi.', 80, 20, 1, 5, 'golem', false),
  (15, 'CHAQMOQ REYPER',     'Bo''ron Jallodi',                27,  310,   6, '⚡', 'O''rta',    'Chaqmoq tezligida uradi. Nafasni buzmasdan tempni ko''tar!', 78, 24, 1, 6, 'storm', false),
  (16, 'QUTB SOHIBI',        'Muz Elchisi',                    30,  350,   7, '❄️', 'O''rta',    'Olov vodiysiga muzlikdan kelgan sovuq sinov.', 76, 26, 1, 7, 'frost', false),
  (4,  'INFERNO AJDAR',      'Olov Qanoti',                    34,  410,   8, '🐉', 'O''rta',    'Nafasi temirni eritadi. G''azab bosqichida ehtiyot bo''l!', 74, 30, 1, 8, 'dragon', false),
  (17, 'KOSMIK SOQCHI',      'Yulduz Darvozaboni',             38,  470,   9, '🌌', 'O''rta',    'Qal''a ostonasidagi sirli soqchi. Uni yengib boshliqqa yo''l och!', 72, 35, 1, 9, 'void', false),
  (18, 'VULQON TITANI',      'Kul Vodiysi Hukmdori',           44,  600,  10, '🔥', 'Qiyin',     '1-XARITA BOSSI! Uni yeng va Muzlik Qal''asiga darvoza ochiladi.', 75, 60, 1, 10, 'titan', true),

  -- REALM 2: MUZLIK QAL'ASI (11–20)
  (19, 'QOR ARVOHI',         'Muz Qo''riqchisi',               46,  650,  11, '❄️', 'O''rta',    'Bo''ron ichida ko''rinmay qoladi. Har bir repni qat''iy bajar.', 72, 42, 2, 1, 'frost', false),
  (5,  'MANGULIK RITSARI',   'Qabriston Sardori',              49,  700,  12, '💀', 'O''rta',    'Sovuq qilichi po''latdan qattiq. Komboni uzmaslik — kalit.', 70, 46, 2, 2, 'bone', false),
  (20, 'OBSIDIAN BO''RI',    'Qoya Yirtqichi',                 52,  760,  13, '🐺', 'Qiyin',     'Tezkor sakrashlari bilan tinim bermaydi. Tempni tushirma!', 68, 50, 2, 3, 'beast', false),
  (21, 'QO''RG''ON SARKARDASI','Shimol Generali',              55,  820,  14, '⚔️', 'Qiyin',     'Muzlik armiyasining bosh qo''mondoni. Qattiq jang kutyapti.', 68, 55, 2, 4, 'warlord', false),
  (6,  'QUTB KOLOSSI',       'Muzlik Tog''i',                  58,  900,  15, '🗿', 'Qiyin',     'Har bir qadami qoyalarni larzaga soladi.', 66, 60, 2, 5, 'golem', false),
  (22, 'ZULMAT QO''RIQCHISI','Qora Soya',                      62,  980,  16, '🌑', 'Qiyin',     'Aurora ostida yashiringan sirli qotil.', 65, 65, 2, 6, 'shadow', false),
  (23, 'MOMAQALDIROQ ONI',   'Samoviy Jallod',                 65, 1080,  17, '⚡', 'Qiyin',     'Yashin bilan qurollangan shafqatsiz jangchi.', 64, 72, 2, 7, 'storm', false),
  (7,  'MUZ AJDARHOSI',      'Qorlar Hojasi',                  68, 1200,  18, '🐉', 'Qiyin',     'Buzilgan qanotlari ham butun qal''ani larzaga keltiradi.', 62, 80, 2, 8, 'dragon', false),
  (24, 'ABADIY KUZATUVCHI',  'Vaqt Soyasi',                    72, 1350,  19, '🌌', 'Ekstremal', 'Yulduzlar nuri bilan himoyalangan so''nggi soqchi.', 60, 90, 2, 9, 'void', false),
  (25, 'MUZ IMPERATORI',     'Muzlik Qal''asi Hukmdori',       78, 1700,  20, '👑', 'Ekstremal', '2-XARITA BOSSI! Uni yeng va Chaqmoq Taxtiga yo''l ochiladi!', 65, 140, 2, 10, 'titan', true),

  -- REALM 3: CHAQMOQ TAXTI (21–30)
  (8,  'YASHIN JALLODI',     'Osmon Qorovuli',                 80, 1850,  22, '⚡', 'Ekstremal', 'Osmondagi qal''aning ilk himoyachisi. Tez va kuchli!', 62, 100, 3, 1, 'storm', false),
  (26, 'ZULMAT SHAHZODASI',  'Tungi Merosxo''r',               84, 2000,  24, '🌑', 'Ekstremal', 'Soya ichidan chiqib komboni sindirishga urinadi.', 60, 112, 3, 2, 'shadow', false),
  (9,  'ECLIPSE SHIR',       'Quyosh Yutuvchi',                88, 2200,  26, '🦁', 'Ekstremal', 'Chaqmoq bilan yonayotgan afsonaviy yirtqich.', 58, 125, 3, 3, 'beast', false),
  (27, 'VAQT YIRUVCHISI',    'Abadiy Suyak',                   90, 2400,  28, '💀', 'Ekstremal', 'Soniya va kuchni o''z foydasiga aylantiradi.', 56, 138, 3, 4, 'bone', false),
  (28, 'SAMO GLADIATORI',    'Yulduz Sarkardasi',              94, 2650,  31, '⚔️', 'Ekstremal', 'Minglab janglarda mag''lub bo''lmagan afsonaviy sarkarda.', 56, 150, 3, 5, 'warlord', false),
  (10, 'QORA YULDUZ GOLEM',  'Og''irlik Hukmdori',             98, 2950,  34, '🗿', 'Afsona',    'Qal''a devorlaridan yasalgan yengilmas koloss.', 55, 165, 3, 6, 'golem', false),
  (29, 'APOKALIPSIS AJDARI', 'Qiyomat Qanoti',                102, 3300,  38, '🐉', 'Afsona',    'Olov va chaqmoqni birlashtirgan so''nggi ajdarho.', 54, 185, 3, 7, 'dragon', false),
  (11, 'MUZLIK QOTILI',      'Muzlash Qismati',               108, 3800,  42, '❄️', 'Afsona',    'Eng buyuk jangchilar ham undan oldin chekingan.', 52, 210, 3, 8, 'frost', false),
  (30, 'OLIY TITAN',         'Chaqmoq Cho''qqisi',            114, 4400,  46, '💪', 'Afsona',    'Koinot Hukmdori oldidagi so''nggi bahaybat sinov.', 52, 240, 3, 9, 'titan', false),
  (12, 'KOINOT HUKMDORI',    'Pushup Legends Final Boss',     125, 6000,  50, '👑', 'Afsona',    '3-XARITA BOSSI! Uni yeng va Qonli Cho''l xaritasiga darvoza ochiladi!', 55, 350, 3, 10, 'void', true),

  -- REALM 4: QONLI CHO'L (31–40)
  (31, 'QUM QOTILI',         'Bo''ron Soyasi',                130, 6500,  52, '🌑', 'Ekstremal', 'Qizil qum bo''ronidan to''satdan zarba beruvchi jangchi.', 60, 260, 4, 1, 'shadow', false),
  (32, 'MIS GLADIATORI',     'Cho''l Qamoqxonachisi',         136, 7000,  54, '⚔️', 'Ekstremal', 'Yuzlab janglardan o''tgan qattiq temir sarkarda.', 58, 280, 4, 2, 'warlord', false),
  (33, 'BARXAN YIRTQICHI',   'Olovli Arslon',                 142, 7600,  56, '🦁', 'Ekstremal', 'Qizib turgan qumlarda yashovchi afsonaviy mahluq.', 58, 300, 4, 3, 'beast', false),
  (34, 'OBELISK RITSARI',    'La''natlangan Suyak',           148, 8200,  58, '💀', 'Afsona',    'Qora obelisklar kuchidan qayta tirilgan qadimiy ruh.', 56, 325, 4, 4, 'bone', false),
  (35, 'QUYOSH GOLEMI',      'Olovli Qoya',                   155, 9000,  60, '🗿', 'Afsona',    'Cho''l issig''ida toblangan bahaybat tosh dev.', 56, 350, 4, 5, 'golem', false),
  (36, 'BO''RON SULTONI',    'Yashin Qo''mondoni',            162, 9800,  63, '⚡', 'Afsona',    'Qum va chaqmoqni aralashtirib hujum qiladi.', 55, 380, 4, 6, 'storm', false),
  (37, 'TUNGI MUZ SHOHI',    'Sovuq Sarob',                   168, 10800, 66, '❄️', 'Afsona',    'Jazirama cho''l kechasida paydo bo''luvchi muz hukmdori.', 55, 410, 4, 7, 'frost', false),
  (38, 'SAHRO AJDARHOSI',    'Qonli Qanot',                   175, 12000, 69, '🐉', 'Afsona',    'Osmondagi qizil bulutlarni yirtib uchuvchi ajdarho.', 54, 450, 4, 8, 'dragon', false),
  (39, 'SOYA IMPERATORI',    'Obelisk Qo''riqchisi',          182, 13500, 72, '🌌', 'Afsona',    'Qonli Cho''l boshlig''idan oldingi so''nggi to''siq.', 54, 500, 4, 9, 'void', false),
  (40, 'QONLI TITAN',        'Qonli Cho''l Hukmdori',         195, 16000, 75, '🩸', 'Afsona',    '4-XARITA BOSSI! Uni yeng va Abadiyat Darvozasini och!', 58, 700, 4, 10, 'titan', true),

  -- REALM 5: ABADIYAT DARVOZASI (41–50)
  (41, 'ASTRAL QOROVUL',     'Yulduz Darvozasi',              200, 17500, 77, '❄️', 'Afsona',    'Portal ostonasida turgan yorug'' va sovuq himoyachi.', 60, 550, 5, 1, 'frost', false),
  (42, 'NEBULA SOYASI',      'Tuman Qotili',                  210, 19000, 80, '🌑', 'Afsona',    'Koinot changlari orasidan ko''rinmay hujum qiladi.', 58, 600, 5, 2, 'shadow', false),
  (43, 'GALAKTIKA LICH',     'Vaqt Ustasi',                   220, 21000, 83, '💀', 'Afsona',    'Abadiy suyak va yashil yulduz energiyasidan yaralgan.', 58, 650, 5, 3, 'bone', false),
  (44, 'YULDUZ ARSLONI',     'Koinot Yirtqichi',              230, 23000, 86, '🦁', 'Afsona',    'Yorug''lik tezligida uruvchi afsonaviy mahluq.', 56, 700, 5, 4, 'beast', false),
  (45, 'OLIY SARKARDA',      'Samoviy Gladiator',             240, 25500, 89, '⚔️', 'Afsona',    'Yulduzlar oralig''idagi minglab arenalar g''olibi.', 56, 760, 5, 5, 'warlord', false),
  (46, 'KVANT KOLOSSI',      'Og''irlik Dev',                 250, 28000, 92, '🗿', 'Afsona',    'Qora tuynuk kuchi bilan to''ldirilgan zirhli dev.', 56, 820, 5, 6, 'golem', false),
  (47, 'CHAQMOQ SARKARDASI', 'Momaqaldiroq Hukmdori',         262, 31000, 94, '⚡', 'Afsona',    'Har bir chaqmoq zarbasi qal''ani titratadi.', 55, 900, 5, 7, 'storm', false),
  (48, 'OLOVLI FENIKS AJDAR','Abadiyat Qanoti',               275, 35000, 96, '🐉', 'Afsona',    'O''chmas yulduz olovida yonuvchi ulkan ajdarho.', 55, 1000, 5, 8, 'dragon', false),
  (49, 'SAMO TITANI',        'So''nggi Qo''riqchi',           288, 40000, 98, '💪', 'Afsona',    'Abadiyat Hukmdoridan oldingi eng qudratli dev.', 58, 1200, 5, 9, 'titan', false),
  (50, 'ABADIYAT HUKMDORI',  'Pushup Afsonasi · 100-Daraja Sinovi',300, 50000,100, '👑', 'Afsona',    '5 xarita va 50 bossning eng oliy cho''qqisi! Yeng va mutlaq afsonaga aylan.', 65, 2000, 5, 10, 'void', true)
on conflict (id) do update set
  name = excluded.name,
  title = excluded.title,
  hp = excluded.hp,
  xp = excluded.xp,
  unlock_level = excluded.unlock_level,
  emoji = excluded.emoji,
  difficulty = excluded.difficulty,
  lore = excluded.lore,
  time_limit_seconds = excluded.time_limit_seconds,
  reward = excluded.reward,
  realm_id = excluded.realm_id,
  stage = excluded.stage,
  art_key = excluded.art_key,
  is_realm_boss = excluded.is_realm_boss;

-- =====================================================================
-- 3. LEADERBOARD RPC (supports 'all' | 'week'/'weekly' | 'day')
--    Drops old 3-column signature first to prevent ERROR 42P13
-- =====================================================================
drop function if exists public.get_leaderboard(text);

create or replace function public.get_leaderboard(p_period text default 'all')
returns table (
  user_id uuid,
  username text,
  full_name text,
  xp bigint,
  pushups bigint,
  level integer,
  completed_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period text := lower(coalesce(p_period, 'all'));
  v_since timestamptz;
begin
  if v_period in ('week', 'weekly') then
    v_since := date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count
      from public.profiles p
      join public.rep_log r
        on r.user_id = p.id and r.created_at >= v_since
      where p.banned = false
      group by p.id, p.username, p.full_name, p.completed
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  elsif v_period in ('day', 'daily', 'today') then
    v_since := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             coalesce(sum(r.xp), 0)::bigint as xp,
             coalesce(sum(r.reps), 0)::bigint as pushups,
             public.get_level(coalesce(sum(r.xp), 0)::integer) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count
      from public.profiles p
      join public.rep_log r
        on r.user_id = p.id and r.created_at >= v_since
      where p.banned = false
      group by p.id, p.username, p.full_name, p.completed
      having coalesce(sum(r.xp), 0) > 0
      order by xp desc, pushups desc
      limit 50;
  else
    return query
      select p.id as user_id,
             p.username,
             p.full_name,
             p.xp::bigint as xp,
             p.pushups::bigint as pushups,
             public.get_level(p.xp) as level,
             coalesce(array_length(p.completed, 1), 0)::integer as completed_count
      from public.profiles p
      where p.banned = false
      order by p.xp desc, p.pushups desc
      limit 50;
  end if;
end;
$$;
revoke execute on function public.get_leaderboard(text) from public, anon;
grant execute on function public.get_leaderboard(text) to authenticated;

-- =====================================================================
-- 4. BATTLE PASS STATE RPC (used by src/pages/BattlePass.tsx)
-- =====================================================================
create or replace function public.get_battle_pass_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_bp public.battle_pass_progress%rowtype;
  v_claimed_levels jsonb := '[]'::jsonb;
  v_claimed_milestones jsonb := '[]'::jsonb;
  v_premium_iso text := null;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  insert into public.battle_pass_progress (user_id, level, xp, free_track)
  values (v_id, 1, 0, true)
  on conflict (user_id) do nothing;

  select * into v_bp from public.battle_pass_progress where user_id = v_id;

  select coalesce(jsonb_agg(distinct level order by level), '[]'::jsonb)
    into v_claimed_levels
    from public.battle_pass_claims
   where user_id = v_id;

  select coalesce(jsonb_agg(distinct elem order by elem), '[]'::jsonb)
    into v_claimed_milestones
    from (
      select level as elem
        from public.battle_pass_claims
       where user_id = v_id and track = 'premium'
      union
      select (value)::integer as elem
        from jsonb_array_elements_text(coalesce(v_bp.claimed_milestones, '[]'::jsonb))
       where value ~ '^[0-9]+$'
    ) s;

  if v_bp.premium_until is not null then
    v_premium_iso := to_char(v_bp.premium_until, 'YYYY-MM-DD') || 'T23:59:59Z';
  end if;

  return jsonb_build_object(
    'level', v_bp.level,
    'xp', v_bp.xp,
    'premium_until', v_premium_iso,
    'claimed_milestones', v_claimed_milestones,
    'claimed_levels', v_claimed_levels
  );
end;
$$;
revoke execute on function public.get_battle_pass_state() from public, anon;
grant execute on function public.get_battle_pass_state() to authenticated;

-- =====================================================================
-- 5. DAILY LOGIN STATUS RPC (UTC + bonus_streak, never workout streak)
-- =====================================================================
alter table public.profiles
  add column if not exists bonus_streak integer not null default 0,
  add column if not exists last_bonus_date date;

create or replace function public.get_daily_login_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_yesterday date := (clock_timestamp() at time zone 'UTC')::date - 1;
  v_login public.user_daily_login%rowtype;
  v_last_date date;
  v_bonus_streak integer := 0;
  v_streak_day integer := 0;
  v_claimed_today boolean := false;
  v_claimed_milestones jsonb := '[]'::jsonb;
  v_next_rewards jsonb := '[]'::jsonb;
  v_milestones jsonb := '[]'::jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_login
    from public.user_daily_login
   where user_id = v_id and login_date = v_today;

  if found and v_login.claimed then
    v_streak_day := v_login.streak_day;
    v_claimed_today := true;
    v_last_date := v_today;
  else
    select coalesce(bonus_streak, 0), last_bonus_date
      into v_bonus_streak, v_last_date
      from public.profiles
     where id = v_id;

    -- Keep streak alive only if last claim was yesterday (UTC)
    if v_last_date = v_yesterday then
      v_streak_day := greatest(0, least(365, v_bonus_streak));
    else
      v_streak_day := 0;
    end if;
  end if;

  select coalesce(jsonb_agg(milestone_day order by milestone_day), '[]'::jsonb)
    into v_claimed_milestones
    from public.user_claimed_milestones
   where user_id = v_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'day', d.day_number,
    'amount', d.reward_amount,
    'is_milestone', d.is_milestone,
    'milestone_name', d.milestone_name
  ) order by d.day_number), '[]'::jsonb)
    into v_next_rewards
    from public.daily_reward_config d
   where d.day_number > v_streak_day and d.day_number <= v_streak_day + 7;

  select coalesce(jsonb_agg(jsonb_build_object(
    'day', d.day_number,
    'amount', d.reward_amount,
    'milestone_name', d.milestone_name,
    'claimed', (c.milestone_day is not null)
  ) order by d.day_number), '[]'::jsonb)
    into v_milestones
    from public.daily_reward_config d
    left join public.user_claimed_milestones c
      on c.user_id = v_id and c.milestone_day = d.day_number
   where d.is_milestone = true;

  return jsonb_build_object(
    'streak_day', v_streak_day,
    'last_claim_date', v_last_date,
    'claimed_today', v_claimed_today,
    'can_claim', not v_claimed_today,
    'claimed_milestones', v_claimed_milestones,
    'next_rewards', v_next_rewards,
    'milestones', v_milestones
  );
end;
$$;
revoke execute on function public.get_daily_login_status() from public, anon;
grant execute on function public.get_daily_login_status() to authenticated;

-- =====================================================================
-- 6. DUELS SYNC + DOUBLE-ENTRY ESCROW LOCKING (5-BUCKET WALLET)
-- =====================================================================
alter table public.duels
  add column if not exists stake integer not null default 0;

alter table public.duels drop constraint if exists duels_stake_check;
alter table public.duels
  add constraint duels_stake_check check (stake >= 0 and stake <= 1000);

alter table public.duel_players
  add column if not exists stake_locked integer not null default 0,
  add column if not exists stake_meta jsonb not null default '{}'::jsonb;

-- Internal helper: lock a player's duel stake into wallets.locked_balance & escrow_pool
create or replace function public.lock_duel_stake_internal(
  p_user_id uuid,
  p_duel_id uuid,
  p_amount integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_w public.wallets%rowtype;
  v_rem bigint := p_amount;
  v_take_bonus bigint := 0;
  v_take_earned bigint := 0;
  v_take_ref bigint := 0;
  v_take_purch bigint := 0;
  v_new_balance bigint;
  v_meta jsonb;
begin
  if p_amount is null or p_amount <= 0 then
    return '{}'::jsonb;
  end if;

  insert into public.wallets (user_id, updated_at)
  values (p_user_id, now())
  on conflict (user_id) do nothing;

  select * into v_w from public.wallets where user_id = p_user_id for update;
  if v_w.balance < p_amount then
    raise exception 'insufficient_funds';
  end if;

  -- Spendable priority: bonus -> earned -> refundable -> purchased
  v_take_bonus := least(v_w.bonus_balance, v_rem);
  v_rem := v_rem - v_take_bonus;

  v_take_earned := least(v_w.earned_balance, v_rem);
  v_rem := v_rem - v_take_earned;

  v_take_ref := least(v_w.refundable_balance, v_rem);
  v_rem := v_rem - v_take_ref;

  v_take_purch := least(v_w.purchased_balance, v_rem);
  v_rem := v_rem - v_take_purch;

  v_new_balance := greatest(0, v_w.balance - p_amount);
  v_meta := jsonb_build_object(
    'bonus', v_take_bonus,
    'earned', v_take_earned,
    'refundable', v_take_ref,
    'purchased', v_take_purch
  );

  update public.wallets
     set balance = v_new_balance,
         bonus_balance = greatest(0, bonus_balance - v_take_bonus),
         earned_balance = greatest(0, earned_balance - v_take_earned),
         refundable_balance = greatest(0, refundable_balance - v_take_ref),
         purchased_balance = greatest(0, purchased_balance - v_take_purch),
         locked_balance = locked_balance + p_amount,
         updated_at = now()
   where user_id = p_user_id;

  insert into public.wallet_ledger (
    user_id, delta, reason, ref_id, bucket, balance_after, treasury_account, metadata
  ) values (
    p_user_id,
    -p_amount,
    'duel_stake',
    format('duel_stake:%s:%s', p_duel_id::text, p_user_id::text),
    'locked',
    v_new_balance,
    'escrow_pool',
    v_meta
  ) on conflict (user_id, reason, ref_id) where ref_id is not null do nothing;

  perform public.record_treasury_flow('escrow_pool', p_amount);
  return v_meta;
end;
$$;
revoke execute on function public.lock_duel_stake_internal(uuid, uuid, integer) from public, anon, authenticated;

-- Internal helper: refund locked stakes for a duel (cancel or tie)
create or replace function public.refund_duel_stakes_internal(p_duel_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dp record;
  v_b bigint;
  v_e bigint;
  v_r bigint;
  v_p bigint;
  v_new_balance bigint;
begin
  for v_dp in
    select duel_id, user_id, stake_locked, stake_meta
      from public.duel_players
     where duel_id = p_duel_id and stake_locked > 0
     for update
  loop
    v_b := coalesce((v_dp.stake_meta->>'bonus')::bigint, 0);
    v_e := coalesce((v_dp.stake_meta->>'earned')::bigint, 0);
    v_r := coalesce((v_dp.stake_meta->>'refundable')::bigint, 0);
    v_p := coalesce((v_dp.stake_meta->>'purchased')::bigint, 0);

    -- Fallback if metadata missing: return to earned_balance
    if (v_b + v_e + v_r + v_p) <> v_dp.stake_locked then
      v_b := 0; v_r := 0; v_p := 0; v_e := v_dp.stake_locked;
    end if;

    update public.wallets
       set balance = balance + v_dp.stake_locked,
           bonus_balance = bonus_balance + v_b,
           earned_balance = earned_balance + v_e,
           refundable_balance = refundable_balance + v_r,
           purchased_balance = purchased_balance + v_p,
           locked_balance = greatest(0, locked_balance - v_dp.stake_locked),
           updated_at = now()
     where user_id = v_dp.user_id
     returning balance into v_new_balance;

    insert into public.wallet_ledger (
      user_id, delta, reason, ref_id, bucket, balance_after, treasury_account, metadata
    ) values (
      v_dp.user_id,
      v_dp.stake_locked,
      'duel_refund',
      format('duel_refund:%s:%s', p_duel_id::text, v_dp.user_id::text),
      'earned',
      v_new_balance,
      'escrow_pool',
      coalesce(v_dp.stake_meta, '{}'::jsonb)
    ) on conflict (user_id, reason, ref_id) where ref_id is not null do nothing;

    perform public.record_treasury_flow('escrow_pool', -v_dp.stake_locked);

    update public.duel_players
       set stake_locked = 0, stake_meta = '{}'::jsonb
     where duel_id = p_duel_id and user_id = v_dp.user_id;
  end loop;
end;
$$;
revoke execute on function public.refund_duel_stakes_internal(uuid) from public, anon, authenticated;

-- Internal helper: settle escrow pot to winner on finish
create or replace function public.settle_duel_pot_internal(
  p_duel_id uuid,
  p_winner_id uuid
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_pot integer := 0;
  v_dp record;
  v_new_balance bigint;
begin
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then return 0; end if;

  if p_winner_id is null then
    perform public.refund_duel_stakes_internal(p_duel_id);
    return 0;
  end if;

  select coalesce(sum(stake_locked), 0)::integer into v_pot
    from public.duel_players
   where duel_id = p_duel_id;

  if v_pot > 0 then
    for v_dp in
      select user_id, stake_locked
        from public.duel_players
       where duel_id = p_duel_id and stake_locked > 0
       for update
    loop
      update public.wallets
         set locked_balance = greatest(0, locked_balance - v_dp.stake_locked),
             lifetime_spent = lifetime_spent + case when v_dp.user_id <> p_winner_id then v_dp.stake_locked else 0 end,
             updated_at = now()
       where user_id = v_dp.user_id;

      update public.duel_players
         set stake_locked = 0, stake_meta = '{}'::jsonb
       where duel_id = p_duel_id and user_id = v_dp.user_id;
    end loop;

    update public.wallets
       set balance = balance + v_pot,
           earned_balance = earned_balance + v_pot,
           total_earned = total_earned + v_pot,
           updated_at = now()
     where user_id = p_winner_id
     returning balance into v_new_balance;

    insert into public.wallet_ledger (
      user_id, delta, reason, ref_id, bucket, balance_after, treasury_account
    ) values (
      p_winner_id,
      v_pot,
      'duel_win',
      format('duel_win:%s', p_duel_id::text),
      'earned',
      v_new_balance,
      'escrow_pool'
    ) on conflict (user_id, reason, ref_id) where ref_id is not null do nothing;

    perform public.record_treasury_flow('escrow_pool', -v_pot);
    return v_pot;
  elsif v_duel.target_reps >= 10 then
    perform public.award_currency(p_winner_id, least(v_duel.target_reps, 100), 'duel', p_duel_id::text);
    return least(v_duel.target_reps, 100);
  end if;

  return 0;
end;
$$;
revoke execute on function public.settle_duel_pot_internal(uuid, uuid) from public, anon, authenticated;

-- Internal helper: unified flat DuelState JSON matching src/pages/Duels.tsx
create or replace function public.get_duel_snapshot_internal(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_host record;
  v_guest record;
  v_players jsonb;
begin
  select * into v_duel from public.duels where id = p_duel_id;
  if not found then raise exception 'no_duel'; end if;

  select dp.user_id, dp.reps, p.full_name, p.username
    into v_host
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id and dp.user_id = v_duel.created_by
   limit 1;

  select dp.user_id, dp.reps, p.full_name, p.username
    into v_guest
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id and dp.user_id <> v_duel.created_by
   order by dp.reps desc
   limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', dp.user_id,
    'username', p.username,
    'full_name', p.full_name,
    'reps', dp.reps,
    'finished_at', dp.finished_at
  ) order by dp.reps desc, dp.finished_at asc nulls last), '[]'::jsonb)
    into v_players
    from public.duel_players dp
    join public.profiles p on p.id = dp.user_id
   where dp.duel_id = p_duel_id;

  return jsonb_build_object(
    'id', v_duel.id,
    'duel_id', v_duel.id,
    'code', v_duel.code,
    'status', v_duel.status,
    'target_reps', v_duel.target_reps,
    'stake', coalesce(v_duel.stake, 0),
    'host_id', v_duel.created_by,
    'guest_id', v_guest.user_id,
    'host_reps', coalesce(v_host.reps, 0),
    'guest_reps', coalesce(v_guest.reps, 0),
    'host_name', coalesce(v_host.full_name, v_host.username, 'Jangchi'),
    'guest_name', case when v_guest.user_id is not null then coalesce(v_guest.full_name, v_guest.username) else null end,
    'winner_id', v_duel.winner_id,
    'time_limit_seconds', v_duel.time_limit_seconds,
    'deadline', v_duel.deadline,
    'remaining', case
      when v_duel.status = 'live' and v_duel.deadline is not null
      then greatest(0, extract(epoch from (v_duel.deadline - clock_timestamp()))::integer)
      else null
    end,
    'players', v_players
  );
end;
$$;
revoke execute on function public.get_duel_snapshot_internal(uuid) from public, anon, authenticated;

-- Drop old 3-arg create_duel overload before adding p_stake parameter
drop function if exists public.create_duel(integer, integer, integer);

create or replace function public.create_duel(
  p_target_reps integer,
  p_stake integer default 0,
  p_time_limit_seconds integer default null,
  p_boss_id integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_code text;
  v_duel uuid;
  v_stake integer := coalesce(p_stake, 0);
  v_meta jsonb := '{}'::jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_target_reps is null or p_target_reps < 5 or p_target_reps > 500 then raise exception 'bad_target'; end if;
  if v_stake < 0 or v_stake > 1000 then raise exception 'bad_stake'; end if;
  if p_time_limit_seconds is not null and p_time_limit_seconds not in (30,60,120,300) then raise exception 'bad_time'; end if;
  if p_boss_id is not null and not exists (select 1 from public.bosses where id = p_boss_id) then
    raise exception 'no_boss';
  end if;

  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (
      select 1 from public.duels where code = v_code and status in ('waiting','countdown','live')
    );
  end loop;

  insert into public.duels (code, boss_id, target_reps, stake, time_limit_seconds, status, created_by)
  values (v_code, p_boss_id, p_target_reps, v_stake, p_time_limit_seconds, 'waiting', v_id)
  returning id into v_duel;

  if v_stake > 0 then
    v_meta := public.lock_duel_stake_internal(v_id, v_duel, v_stake);
  end if;

  insert into public.duel_players (duel_id, user_id, stake_locked, stake_meta)
  values (v_duel, v_id, v_stake, v_meta);

  return public.get_duel_snapshot_internal(v_duel);
end;
$$;
revoke execute on function public.create_duel(integer, integer, integer, integer) from public, anon;
grant execute on function public.create_duel(integer, integer, integer, integer) to authenticated;

-- join_duel: locks matching stake for guest and returns full DuelState
create or replace function public.join_duel(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_duel public.duels%rowtype;
  v_count integer;
  v_stake integer := 0;
  v_meta jsonb := '{}'::jsonb;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  if p_code is null or trim(p_code) = '' then raise exception 'no_code'; end if;

  select * into v_duel from public.duels where code = upper(trim(p_code)) for update;
  if not found then raise exception 'no_duel'; end if;
  if v_duel.status <> 'waiting' then raise exception 'not_waiting'; end if;

  select count(*) into v_count from public.duel_players where duel_id = v_duel.id;
  v_stake := coalesce(v_duel.stake, 0);

  -- Staked duels are strictly 1v1 so pot = stake * 2
  if (v_stake > 0 and v_count >= 2) or v_count >= 4 then
    raise exception 'full';
  end if;
  if exists (select 1 from public.duel_players where duel_id = v_duel.id and user_id = v_id) then
    return public.get_duel_snapshot_internal(v_duel.id);
  end if;

  if v_stake > 0 then
    v_meta := public.lock_duel_stake_internal(v_id, v_duel.id, v_stake);
  end if;

  insert into public.duel_players (duel_id, user_id, stake_locked, stake_meta)
  values (v_duel.id, v_id, v_stake, v_meta);

  return public.get_duel_snapshot_internal(v_duel.id);
end;
$$;
revoke execute on function public.join_duel(text) from public, anon;
grant execute on function public.join_duel(text) to authenticated;

-- start_duel: host starts the duel once >= 2 players joined
create or replace function public.start_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_count integer;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;
  if v_duel.created_by <> auth.uid() then raise exception 'not_host'; end if;
  if v_duel.status <> 'waiting' and v_duel.status <> 'countdown' then
    return public.get_duel_snapshot_internal(p_duel_id);
  end if;

  select count(*) into v_count from public.duel_players where duel_id = p_duel_id;
  if v_count < 2 then raise exception 'need_players'; end if;

  update public.duels
     set status = 'live',
         started_at = now(),
         deadline = case
           when v_duel.time_limit_seconds is not null
           then now() + make_interval(secs => v_duel.time_limit_seconds)
           else null
         end
   where id = p_duel_id;

  return public.get_duel_snapshot_internal(p_duel_id);
end;
$$;
revoke execute on function public.start_duel(uuid) from public, anon;
grant execute on function public.start_duel(uuid) to authenticated;

-- cancel_duel: host can cancel waiting room and refund all locked stakes
create or replace function public.cancel_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;
  if v_duel.created_by <> auth.uid() then raise exception 'not_host'; end if;
  if v_duel.status <> 'waiting' then raise exception 'cannot_cancel'; end if;

  perform public.refund_duel_stakes_internal(p_duel_id);
  update public.duels
     set status = 'cancelled', finished_at = now()
   where id = p_duel_id;

  return jsonb_build_object('ok', true, 'status', 'cancelled');
end;
$$;
revoke execute on function public.cancel_duel(uuid) from public, anon;
grant execute on function public.cancel_duel(uuid) to authenticated;

-- finish_duel: resolves expiry/winner and settles or refunds escrow pot
create or replace function public.finish_duel(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_duel public.duels%rowtype;
  v_top_user uuid;
  v_top_reps integer;
  v_tied integer;
  v_winner uuid := null;
  v_payout integer := 0;
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;
  if not exists (
    select 1 from public.duel_players where duel_id = p_duel_id and user_id = auth.uid()
  ) then
    raise exception 'not_in_duel';
  end if;
  if v_duel.status not in ('live','countdown') then
    return jsonb_build_object('winner_id', v_duel.winner_id, 'duel', public.get_duel_snapshot_internal(p_duel_id));
  end if;

  select user_id, reps into v_top_user, v_top_reps
    from public.duel_players
   where duel_id = p_duel_id
   order by reps desc, finished_at asc nulls last
   limit 1;

  if v_top_user is not null then
    select count(*) into v_tied
      from public.duel_players
     where duel_id = p_duel_id and reps = v_top_reps;
    if v_tied = 1 then v_winner := v_top_user; end if;
  end if;

  update public.duels
     set status = 'finished', winner_id = v_winner, finished_at = now()
   where id = p_duel_id;

  v_payout := public.settle_duel_pot_internal(p_duel_id, v_winner);

  return jsonb_build_object(
    'winner_id', v_winner,
    'currency', v_payout,
    'duel', public.get_duel_snapshot_internal(p_duel_id)
  );
end;
$$;
revoke execute on function public.finish_duel(uuid) from public, anon;
grant execute on function public.finish_duel(uuid) to authenticated;

-- duel_rep: preserves 400ms rate limit, quests, achievements & settles escrow pot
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
  v_winner uuid;
  v_payout integer := 0;
begin
  if v_id is null then raise exception 'no_auth'; end if;

  select * into v_duel from public.duels where id = p_duel_id for update;
  if not found then raise exception 'no_duel'; end if;

  if v_duel.status = 'live' and v_duel.deadline is not null and v_duel.deadline < v_now then
    perform public.finish_duel(p_duel_id);
    select winner_id into v_winner from public.duels where id = p_duel_id;
    return jsonb_build_object(
      'reps', 0,
      'target', v_duel.target_reps,
      'won', false,
      'expired', true,
      'winner_id', v_winner,
      'duel', public.get_duel_snapshot_internal(p_duel_id)
    );
  end if;

  if v_duel.status <> 'live' then raise exception 'not_live'; end if;

  select * into v_dp from public.duel_players
   where duel_id = p_duel_id and user_id = v_id
   for update;
  if not found then raise exception 'not_in_duel'; end if;
  if v_dp.finished_at is not null then raise exception 'already_done'; end if;

  if v_dp.last_rep_at is not null
     and extract(epoch from (v_now - v_dp.last_rep_at)) < 0.4 then
    raise exception 'too_fast';
  end if;

  update public.duel_players
     set reps = reps + 1,
         last_rep_at = v_now
   where duel_id = p_duel_id and user_id = v_id
   returning * into v_dp;

  if v_dp.reps = 1 then
    perform public.progress_quest_internal('duels_joined', 1);
  end if;

  if v_dp.reps >= v_duel.target_reps then
    update public.duel_players set finished_at = v_now
     where duel_id = p_duel_id and user_id = v_id;
    update public.duels
       set status = 'finished', winner_id = v_id, finished_at = v_now
     where id = p_duel_id;
    update public.profiles set xp = xp + 100 where id = v_id;
    insert into public.rep_log (user_id, reps, xp, session_id, source)
    values (v_id, 0, 100, 'duel_' || p_duel_id::text, 'duel');

    v_payout := public.settle_duel_pot_internal(p_duel_id, v_id);

    perform public.progress_quest_internal('duels_won', 1);
    perform public.check_achievements(v_id);

    return jsonb_build_object(
      'reps', v_dp.reps,
      'target', v_duel.target_reps,
      'won', true,
      'currency', v_payout,
      'duel', public.get_duel_snapshot_internal(p_duel_id)
    );
  end if;

  return jsonb_build_object(
    'reps', v_dp.reps,
    'target', v_duel.target_reps,
    'won', false,
    'duel', public.get_duel_snapshot_internal(p_duel_id)
  );
end;
$$;
revoke execute on function public.duel_rep(uuid) from public, anon;
grant execute on function public.duel_rep(uuid) to authenticated;

-- get_duel_state: participant-only flat DuelState JSON
create or replace function public.get_duel_state(p_duel_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'no_auth'; end if;
  if not exists (
    select 1 from public.duel_players where duel_id = p_duel_id and user_id = auth.uid()
  ) then
    raise exception 'not_in_duel';
  end if;
  return public.get_duel_snapshot_internal(p_duel_id);
end;
$$;
revoke execute on function public.get_duel_state(uuid) from public, anon;
grant execute on function public.get_duel_state(uuid) to authenticated;

-- =====================================================================
-- VERIFICATION QUERIES (run separately in Supabase SQL Editor after!)
-- =====================================================================
-- 1) Confirm 50 bosses & level cap 100:
-- select count(*) as boss_count, min(unlock_level) as min_lvl, max(unlock_level) as max_lvl from public.bosses;
-- select public.get_level(9999999) as max_level_check;
--
-- 2) Confirm leaderboard RPC returns 7 columns without error:
-- select * from public.get_leaderboard('all') limit 5;
--
-- 3) Confirm Battle Pass & Daily status RPCs (run while logged in or check pg_proc):
-- select proname, pg_get_function_identity_arguments(oid)
--   from pg_proc
--  where pronamespace = 'public'::regnamespace
--    and proname in ('get_battle_pass_state','get_daily_login_status','get_leaderboard','create_duel','join_duel','cancel_duel','get_duel_state');
--
-- 4) Confirm zero wallet bucket mismatch:
-- select coalesce(sum(balance - (earned_balance + purchased_balance + bonus_balance + refundable_balance)), 0) as bucket_mismatch
--   from public.wallets;
