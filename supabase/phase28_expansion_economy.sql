-- =====================================================================
-- PUSHUP LEGENDS — Phase 28: 10 Realms / 100 Bosses, Tightened YADRO
-- Economy & Free Realm-Clear Drop Chests
--
-- 100% IDEMPOTENT & NON-DESTRUCTIVE.
-- Run in Supabase SQL Editor AFTER phase27_shop_drops.sql.
-- Zero existing users, balances, items, or history are deleted.
-- =====================================================================

-- =====================================================================
-- 1. WIDEN bosses CONSTRAINTS (10 REALMS × 10 BOSSES = 100 BOSSES)
--    AND UPSERT ALL 100 BOSSES WITH TIGHTENED YADRO REWARDS
-- =====================================================================
alter table public.bosses drop constraint if exists bosses_realm_stage_check;
alter table public.bosses
  add constraint bosses_realm_stage_check check (
    realm_id between 1 and 10 and stage between 1 and 10
  );

alter table public.bosses drop constraint if exists bosses_unlock_level_check;
alter table public.bosses
  add constraint bosses_unlock_level_check check (unlock_level between 1 and 100);

insert into public.bosses (
  id, name, title, hp, xp, unlock_level, emoji, difficulty, lore,
  time_limit_seconds, reward, realm_id, stage, art_key, is_realm_boss
) values
  -- REALM 1: KUL VODIYSI (1–10)
  (1,  'KUL SOYASI',          'Darvoza Qo''riqchisi',        10,   120,  1, '🌑', 'Oson',      'Vodiyning kirishida turgan ilk soya. Tez boshlab ritmni ushla!', 90, 2, 1, 1, 'shadow', false),
  (13, 'ZANJIRLI LICH',       'Yashil Olov Ritsari',         13,   150,  2, '💀', 'Oson',      'Qadimiy zindondan tirilgan suyak jangchi. Har bir zarba uning zanjirini uzadi.', 88, 3, 1, 2, 'bone', false),
  (2,  'MAGMA SHIR',          'Vulqon Yirtqichi',            16,   180,  2, '🦁', 'Oson',      'Tosh yolidan lava tomchilayotgan yirtqich. To''xtamasdan bosim ber!', 85, 3, 1, 3, 'beast', false),
  (14, 'QONLI GLADIATOR',     'Arena Chempioni',             19,   210,  3, '⚔️', 'Oson',      'Shoxli dubulg''a ortida shafqatsiz tajriba yashiringan. Kombo qil!', 82, 4, 1, 4, 'warlord', false),
  (3,  'TEMIR KOLOSS',        'Po''lat Qo''rg''on',          24,   270,  4, '🗿', 'O''rta',    'Og''ir zirhli ulkan dev. Kritik zarbalar uning qalqonini parchalaydi.', 80, 5, 1, 5, 'golem', false),
  (15, 'CHAQMOQ REYPER',      'Bo''ron Jallodi',             27,   310,  5, '⚡', 'O''rta',    'Chaqmoq tezligida uradi. Nafasni buzmasdan tempni ko''tar!', 78, 6, 1, 6, 'storm', false),
  (16, 'QUTB SOHIBI',         'Muz Elchisi',                 30,   350,  5, '❄️', 'O''rta',    'Olov vodiysiga muzlikdan kelgan sovuq sinov.', 76, 6, 1, 7, 'frost', false),
  (4,  'INFERNO AJDAR',       'Olov Qanoti',                 34,   410,  6, '🐉', 'O''rta',    'Nafasi temirni eritadi. G''azab bosqichida ehtiyot bo''l!', 74, 7, 1, 8, 'dragon', false),
  (17, 'KOSMIK SOQCHI',       'Yulduz Darvozaboni',          38,   470,  7, '🌌', 'O''rta',    'Qal''a ostonasidagi sirli soqchi. Uni yengib boshliqqa yo''l och!', 72, 8, 1, 9, 'void', false),
  (18, 'VULQON TITANI',       'Kul Vodiysi Hukmdori',        44,   600,  8, '🔥', 'Qiyin',     '1-XARITA BOSSI! Uni yeng — bepul sanduq va Muzlik Qal''asiga darvoza ochiladi.', 75, 15, 1, 10, 'titan', true),

  -- REALM 2: MUZLIK QAL'ASI (11–20)
  (19, 'QOR ARVOHI',          'Muz Qo''riqchisi',            46,   650,  9, '❄️', 'O''rta',    'Bo''ron ichida ko''rinmay qoladi. Har bir repni qat''iy bajar.', 72, 8, 2, 1, 'frost', false),
  (5,  'MANGULIK RITSARI',    'Qabriston Sardori',           49,   700, 10, '💀', 'O''rta',    'Sovuq qilichi po''latdan qattiq. Komboni uzmaslik — kalit.', 70, 9, 2, 2, 'bone', false),
  (20, 'OBSIDIAN BO''RI',     'Qoya Yirtqichi',              52,   760, 11, '🐺', 'Qiyin',     'Tezkor sakrashlari bilan tinim bermaydi. Tempni tushirma!', 68, 10, 2, 3, 'beast', false),
  (21, 'QO''RG''ON SARKARDASI','Shimol Generali',            55,   820, 11, '⚔️', 'Qiyin',     'Muzlik armiyasining bosh qo''mondoni. Qattiq jang kutyapti.', 68, 11, 2, 4, 'warlord', false),
  (6,  'QUTB KOLOSSI',        'Muzlik Tog''i',               58,   900, 12, '🗿', 'Qiyin',     'Har bir qadami qoyalarni larzaga soladi.', 66, 12, 2, 5, 'golem', false),
  (22, 'ZULMAT QO''RIQCHISI', 'Qora Soya',                   62,   980, 13, '🌑', 'Qiyin',     'Aurora ostida yashiringan sirli qotil.', 65, 13, 2, 6, 'shadow', false),
  (23, 'MOMAQALDIROQ ONI',    'Samoviy Jallod',              65,  1080, 14, '⚡', 'Qiyin',     'Yashin bilan qurollangan shafqatsiz jangchi.', 64, 14, 2, 7, 'storm', false),
  (7,  'MUZ AJDARHOSI',       'Qorlar Hojasi',               68,  1200, 14, '🐉', 'Qiyin',     'Buzilgan qanotlari ham butun qal''ani larzaga keltiradi.', 62, 15, 2, 8, 'dragon', false),
  (24, 'ABADIY KUZATUVCHI',   'Vaqt Soyasi',                 72,  1350, 15, '🌌', 'Ekstremal', 'Yulduzlar nuri bilan himoyalangan so''nggi soqchi.', 60, 16, 2, 9, 'void', false),
  (25, 'MUZ IMPERATORI',      'Muzlik Qal''asi Hukmdori',    78,  1700, 16, '👑', 'Ekstremal', '2-XARITA BOSSI! Uni yeng — bepul sanduq va Chaqmoq Taxtiga yo''l ochiladi!', 65, 28, 2, 10, 'titan', true),

  -- REALM 3: CHAQMOQ TAXTI (21–30)
  (8,  'YASHIN JALLODI',      'Osmon Qorovuli',              80,  1850, 17, '⚡', 'Ekstremal', 'Osmondagi qal''aning ilk himoyachisi. Tez va kuchli!', 62, 15, 3, 1, 'storm', false),
  (26, 'ZULMAT SHAHZODASI',   'Tungi Merosxo''r',            84,  2000, 18, '🌑', 'Ekstremal', 'Soya ichidan chiqib komboni sindirishga urinadi.', 60, 16, 3, 2, 'shadow', false),
  (9,  'ECLIPSE SHIR',        'Quyosh Yutuvchi',             88,  2200, 19, '🦁', 'Ekstremal', 'Chaqmoq bilan yonayotgan afsonaviy yirtqich.', 58, 18, 3, 3, 'beast', false),
  (27, 'VAQT YIRUVCHISI',     'Abadiy Suyak',                90,  2400, 20, '💀', 'Ekstremal', 'Soniya va kuchni o''z foydasiga aylantiradi.', 56, 20, 3, 4, 'bone', false),
  (28, 'SAMO GLADIATORI',     'Yulduz Sarkardasi',           94,  2650, 21, '⚔️', 'Ekstremal', 'Minglab janglarda mag''lub bo''lmagan afsonaviy sarkarda.', 56, 22, 3, 5, 'warlord', false),
  (10, 'QORA YULDUZ GOLEM',   'Og''irlik Hukmdori',          98,  2950, 22, '🗿', 'Afsona',    'Qal''a devorlaridan yasalgan yengilmas koloss.', 55, 24, 3, 6, 'golem', false),
  (29, 'APOKALIPSIS AJDARI',  'Qiyomat Qanoti',             102,  3300, 23, '🐉', 'Afsona',    'Olov va chaqmoqni birlashtirgan so''nggi ajdarho.', 54, 26, 3, 7, 'dragon', false),
  (11, 'MUZLIK QOTILI',       'Muzlash Qismati',            108,  3800, 23, '❄️', 'Afsona',    'Eng buyuk jangchilar ham undan oldin chekingan.', 52, 28, 3, 8, 'frost', false),
  (30, 'OLIY TITAN',          'Chaqmoq Cho''qqisi',         114,  4400, 24, '💪', 'Afsona',    'Koinot Hukmdori oldidagi so''nggi bahaybat sinov.', 52, 32, 3, 9, 'titan', false),
  (12, 'KOINOT HUKMDORI',     'Chaqmoq Taxti Bossi',        125,  6000, 25, '👑', 'Afsona',    '3-XARITA BOSSI! Uni yeng — bepul sanduq va Qonli Cho''l darvozasi ochiladi!', 55, 48, 3, 10, 'void', true),

  -- REALM 4: QONLI CHO'L (31–40)
  (31, 'QUM QOTILI',          'Bo''ron Soyasi',             130,  6500, 26, '🌑', 'Ekstremal', 'Qizil qum bo''ronidan to''satdan zarba beruvchi jangchi.', 60, 24, 4, 1, 'shadow', false),
  (32, 'MIS GLADIATORI',      'Cho''l Qamoqxonachisi',      136,  7000, 27, '⚔️', 'Ekstremal', 'Yuzlab janglardan o''tgan qattiq temir sarkarda.', 58, 26, 4, 2, 'warlord', false),
  (33, 'BARXAN YIRTQICHI',    'Olovli Arslon',              142,  7600, 28, '🦁', 'Ekstremal', 'Qizib turgan qumlarda yashovchi afsonaviy mahluq.', 58, 28, 4, 3, 'beast', false),
  (34, 'OBELISK RITSARI',     'La''natlangan Suyak',        148,  8200, 29, '💀', 'Afsona',    'Qora obelisklar kuchidan qayta tirilgan qadimiy ruh.', 56, 30, 4, 4, 'bone', false),
  (35, 'QUYOSH GOLEMI',       'Olovli Qoya',                155,  9000, 30, '🗿', 'Afsona',    'Cho''l issig''ida toblangan bahaybat tosh dev.', 56, 32, 4, 5, 'golem', false),
  (36, 'BO''RON SULTONI',     'Yashin Qo''mondoni',         162,  9800, 31, '⚡', 'Afsona',    'Qum va chaqmoqni aralashtirib hujum qiladi.', 55, 35, 4, 6, 'storm', false),
  (37, 'TUNGI MUZ SHOHI',     'Sovuq Sarob',                168, 10800, 32, '❄️', 'Afsona',    'Jazirama cho''l kechasida paydo bo''luvchi muz hukmdori.', 55, 38, 4, 7, 'frost', false),
  (38, 'SAHRO AJDARHOSI',     'Qonli Qanot',                175, 12000, 33, '🐉', 'Afsona',    'Osmondagi qizil bulutlarni yirtib uchuvchi ajdarho.', 54, 40, 4, 8, 'dragon', false),
  (39, 'SOYA IMPERATORI',     'Obelisk Qo''riqchisi',       182, 13500, 34, '🌌', 'Afsona',    'Qonli Cho''l boshlig''idan oldingi so''nggi to''siq.', 54, 44, 4, 9, 'void', false),
  (40, 'QONLI TITAN',         'Qonli Cho''l Hukmdori',      195, 16000, 35, '🩸', 'Afsona',    '4-XARITA BOSSI! Uni yeng — bepul sanduq va Abadiyat Darvozasi ochiladi!', 58, 65, 4, 10, 'titan', true),

  -- REALM 5: ABADIYAT DARVOZASI (41–50)
  (41, 'ASTRAL QOROVUL',      'Yulduz Darvozasi',           200, 17500, 36, '❄️', 'Afsona',    'Portal ostonasida turgan yorug'' va sovuq himoyachi.', 60, 34, 5, 1, 'frost', false),
  (42, 'NEBULA SOYASI',       'Tuman Qotili',               210, 19000, 37, '🌑', 'Afsona',    'Koinot changlari orasidan ko''rinmay hujum qiladi.', 58, 36, 5, 2, 'shadow', false),
  (43, 'GALAKTIKA LICH',      'Vaqt Ustasi',                220, 21000, 38, '💀', 'Afsona',    'Abadiy suyak va yashil yulduz energiyasidan yaralgan.', 58, 38, 5, 3, 'bone', false),
  (44, 'YULDUZ ARSLONI',      'Koinot Yirtqichi',           230, 23000, 39, '🦁', 'Afsona',    'Yorug''lik tezligida uruvchi afsonaviy mahluq.', 56, 40, 5, 4, 'beast', false),
  (45, 'OLIY SARKARDA',       'Samoviy Gladiator',          240, 25500, 40, '⚔️', 'Afsona',    'Yulduzlar oralig''idagi minglab arenalar g''olibi.', 56, 44, 5, 5, 'warlord', false),
  (46, 'KVANT KOLOSSI',       'Og''irlik Dev',              250, 28000, 41, '🗿', 'Afsona',    'Qora tuynuk kuchi bilan to''ldirilgan zirhli dev.', 56, 46, 5, 6, 'golem', false),
  (47, 'CHAQMOQ SARKARDASI',  'Momaqaldiroq Hukmdori',      262, 31000, 42, '⚡', 'Afsona',    'Har bir chaqmoq zarbasi qal''ani titratadi.', 55, 50, 5, 7, 'storm', false),
  (48, 'OLOVLI FENIKS AJDAR', 'Abadiyat Qanoti',            275, 35000, 43, '🐉', 'Afsona',    'O''chmas yulduz olovida yonuvchi ulkan ajdarho.', 55, 54, 5, 8, 'dragon', false),
  (49, 'SAMO TITANI',         'So''nggi Qo''riqchi',        288, 40000, 44, '💪', 'Afsona',    'Abadiyat Hukmdoridan oldingi eng qudratli dev.', 58, 60, 5, 9, 'titan', false),
  (50, 'ABADIYAT HUKMDORI',   'Abadiyat Darvozasi Bossi',   300, 50000, 45, '👑', 'Afsona',    '5-XARITA BOSSI! Uni yeng — bepul sanduq va Zulmat Zindoni ochiladi!', 65, 88, 5, 10, 'void', true),

  -- REALM 6: ZULMAT ZINDONI (51–60)
  (51, 'ZULMAT SOQCHISI',     'Qora Zindon Qo''riqchisi',   310, 52000, 46, '🌑', 'Ekstremal', 'Binafsha tuman ichidan chiqqan birinchi zindon posboni.', 66, 42, 6, 1, 'shadow', false),
  (52, 'SOYA SARKARDASI',     'Suyak Legioneri',            320, 54000, 47, '💀', 'Ekstremal', 'Qorong''u zanjirlarda yashagan sodiq ritsar.', 66, 44, 6, 2, 'bone', false),
  (53, 'TUNGI YIRTQICH',      'Zindon Maxluqi',             332, 56000, 48, '🐺', 'Ekstremal', 'Har bir nafasini soya kuchidan oladigan yirtqich.', 65, 46, 6, 3, 'beast', false),
  (54, 'BINAFSHA GLADIATOR',  'Qonli Qal''a Jallodi',       344, 58000, 49, '⚔️', 'Afsona',    'Og''ir bolta zarbasi bilan zaminni titratadi.', 65, 48, 6, 4, 'warlord', false),
  (55, 'OBSIDIAN KOLOSS',     'Qora Dev',                   356, 61000, 50, '🗿', 'Afsona',    'Tosh va soya sehridan yasalgan mustahkam dev.', 64, 52, 6, 5, 'golem', false),
  (56, 'SOYA REYPER',         'Tuman Chaqmog''i',           368, 64000, 51, '⚡', 'Afsona',    'Qorong''ulikda chaqmoq kabi tezkor hujum qiladi.', 64, 55, 6, 6, 'storm', false),
  (57, 'MUZLAGAN RUH',        'Sovuq Zulmat',               380, 67000, 52, '❄️', 'Afsona',    'Zindonning tubidan chiqqan abadiy sovuq.', 63, 58, 6, 7, 'frost', false),
  (58, 'ZULMAT AJDARHOSI',    'Qora Qanot',                 392, 71000, 54, '🐉', 'Afsona',    'Yorug''likni yutadigan afsonaviy qora ajdar.', 63, 62, 6, 8, 'dragon', false),
  (59, 'ABIS QO''RIQCHISI',   'Bo''shliq Darvozasi',        405, 75000, 56, '🌌', 'Afsona',    'Zindon hukmdoridan oldingi so''nggi to''siq.', 64, 68, 6, 9, 'void', false),
  (60, 'ZULMAT IMPERATORI',   'Zulmat Zindoni Bossi',       420, 82000, 58, '👑', 'Afsona',    '6-XARITA BOSSI! Uni yeng — bepul sanduq va Oltin Saroy ochiladi!', 68, 100, 6, 10, 'titan', true),

  -- REALM 7: OLTIN SAROY (61–70)
  (61, 'OLTIN QOROVUL',       'Saroy Posboni',              430, 85000, 59, '⚔️', 'Afsona',    'Oltin darvozalarni qo''riqlaydigan qat''iy jangchi.', 68, 50, 7, 1, 'warlord', false),
  (62, 'QUYOSH SOYASI',       'Nurli Qotil',                442, 88000, 60, '🌑', 'Afsona',    'Quyosh nuri ostida ko''zdan g''oyib bo''ladi.', 67, 52, 7, 2, 'shadow', false),
  (63, 'BRONZA ARSLON',       'Saroy Yirtqichi',            454, 92000, 61, '🦁', 'Afsona',    'Qadimiy oltindan yasalgan tirik qo''riqchi.', 67, 55, 7, 3, 'beast', false),
  (64, 'TOJLI LICH',          'Qadimiy Shoh',               466, 96000, 62, '💀', 'Afsona',    'Oltin saroyning ilk hukmdori ruhi.', 66, 58, 7, 4, 'bone', false),
  (65, 'QIROL GOLEMI',        'Oltin Qalqon',               480,100000, 63, '🗿', 'Afsona',    'Deyarli sindirib bo''lmaydigan og''ir oltin zirh.', 66, 62, 7, 5, 'golem', false),
  (66, 'NUR CHAQMOG''I',      'Quyosh Jallodi',             494,105000, 64, '⚡', 'Afsona',    'Yorqin zarbalari bilan ritmni sinaydi.', 65, 65, 7, 6, 'storm', false),
  (67, 'MUZ SARKARDASI',      'Sovuq Olmaz',                508,110000, 66, '❄️', 'Afsona',    'Saroy xazinasini qo''riqlayotgan sovuq ustoz.', 65, 68, 7, 7, 'frost', false),
  (68, 'QUYOSH AJDARI',       'Oltin Qanot',                522,116000, 67, '🐉', 'Afsona',    'Osmonni oltin olov bilan yoritadigan ajdarho.', 64, 72, 7, 8, 'dragon', false),
  (69, 'ASTRAL XAZINACHI',    'Qirollik Soqchisi',          538,122000, 69, '🌌', 'Afsona',    'Oltin Titan taxti oldidagi so''nggi to''siq.', 65, 78, 7, 9, 'void', false),
  (70, 'OLTIN TITAN',         'Oltin Saroy Hukmdori',       555,132000, 70, '👑', 'Afsona',    '7-XARITA BOSSI! Uni yeng — bepul sanduq va Zumrad O''rmon ochiladi!', 70, 120, 7, 10, 'titan', true),

  -- REALM 8: ZUMRAD O'RMON (71–80)
  (71, 'ZUMRAD SOYASI',       'Yashil Ovchi',               565,138000, 71, '🌑', 'Afsona',    'Daraxtlar soyasidan chaqmoqdek chiqib keladi.', 70, 58, 8, 1, 'shadow', false),
  (72, 'O''RMON BO''RISI',    'Yashil Yirtqich',            580,144000, 72, '🐺', 'Afsona',    'To''xtamasdan hujum qiluvchi qadimiy o''rmon bo''risi.', 69, 60, 8, 2, 'beast', false),
  (73, 'SHOXLI RITSAR',       'Barg Zirhi',                 595,150000, 73, '💀', 'Afsona',    'Tabiat qudrati bilan himoyalangan sodiq ritsar.', 69, 64, 8, 3, 'bone', false),
  (74, 'QADIMIY SARKARDA',    'O''rmon Generali',           610,156000, 74, '⚔️', 'Afsona',    'Yuz yillik janglar tajribasiga ega himoyachi.', 68, 68, 8, 4, 'warlord', false),
  (75, 'ZUMRAD KOLOSS',       'Ildiz Dev',                  625,164000, 75, '🗿', 'Afsona',    'Qoyalardan va ulkan ildizlardan yaralgan tog'' dev.', 68, 72, 8, 5, 'golem', false),
  (76, 'BO''RON DRUIDI',      'Yashil Yashin',              640,172000, 76, '⚡', 'Afsona',    'Yomg''ir va yashinni chaqiruvchi sirli jangchi.', 67, 76, 8, 6, 'storm', false),
  (77, 'QISHQI RUH',          'Muzlagan O''rmon',           655,180000, 78, '❄️', 'Afsona',    'Tuman orasidagi sovuq va keskin sinov.', 67, 80, 8, 7, 'frost', false),
  (78, 'YASHIL AJDARHO',      'O''rmon Qanoti',             672,190000, 79, '🐉', 'Afsona',    'Qadimiy o''rmon tepasidan uchuvchi afsonaviy ajdar.', 66, 85, 8, 8, 'dragon', false),
  (79, 'ABADIY SHAMAN',       'Ruhlar Qo''riqchisi',        690,200000, 81, '🌌', 'Afsona',    'Zumrad Titan oldidagi so''nggi sirli darvozabon.', 68, 92, 8, 9, 'void', false),
  (80, 'ZUMRAD TITAN',        'Zumrad O''rmon Hukmdori',    710,215000, 82, '👑', 'Afsona',    '8-XARITA BOSSI! Uni yeng — bepul sanduq va Vulkan Tubi ochiladi!', 72, 145, 8, 10, 'titan', true),

  -- REALM 9: VULKAN TUBI (81–90)
  (81, 'LAVA SOYASI',         'Chuqur Qorovul',             725,225000, 83, '🌑', 'Afsona',    'Qaynoq magma ustida kutib turgan birinchi jangchi.', 72, 68, 9, 1, 'shadow', false),
  (82, 'KUL RITSARI',         'Olovli Suyak',               742,235000, 84, '💀', 'Afsona',    'Vulkan tubida ham so''nmaydigan qadimiy jangchi.', 72, 72, 9, 2, 'bone', false),
  (83, 'MAGMA MAXLUQ',        'Olovli Yirtqich',            760,245000, 85, '🦁', 'Afsona',    'Qizil toshlardan yaralgan tezkor yirtqich.', 71, 76, 9, 3, 'beast', false),
  (84, 'OLOV GLADIATORI',     'Krakatoa Chempioni',         778,256000, 86, '⚔️', 'Afsona',    'Qaynoq maydonda minglab janglarda g''olib chiqqan.', 71, 80, 9, 4, 'warlord', false),
  (85, 'VULQON KOLOSSI',      'Qaynoq Tog''',               796,268000, 87, '🗿', 'Afsona',    'Har bir zarbasi lava to''lqinlarini qo''zg''atadi.', 70, 84, 9, 5, 'golem', false),
  (86, 'OLOV BO''RONI',       'Magma Jallodi',              815,280000, 88, '⚡', 'Afsona',    'Kul va chaqmoqni aralashtirib hujum qiladi.', 70, 88, 9, 6, 'storm', false),
  (87, 'QORA MUZ SOHIBI',     'Qarama-qarshi Kuch',         834,292000, 89, '❄️', 'Afsona',    'Olov ichida muz qalqoni bilan jang qiladi.', 69, 94, 9, 7, 'frost', false),
  (88, 'QADIMIY MAGMA AJDAR', 'Vulqon Qiroli',              854,306000, 90, '🐉', 'Afsona',    'Qizil osmonni titratuvchi eng dahshatli ajdarho.', 70, 100, 9, 8, 'dragon', false),
  (89, 'OLOVLI SOYA',         'Vulkan Darvozaboni',         875,320000, 91, '🌌', 'Afsona',    'So''nggi xarita oldidagi eng og''ir qo''riqchi.', 72, 110, 9, 9, 'void', false),
  (90, 'INFERNO TITAN',       'Vulkan Tubi Hukmdori',       900,340000, 92, '🔥', 'Afsona',    '9-XARITA BOSSI! Uni yeng — bepul sanduq va Yulduzlar Taxti ochiladi!', 75, 175, 9, 10, 'titan', true),

  -- REALM 10: YULDUZLAR TAXTI (91–100)
  (91, 'KOINOT POSBONI',      'Yulduz Darvozasi',           915,355000, 92, '❄️', 'Afsona',    'Yakuniy xaritaga kirishning birinchi yorqin sinovi.', 75, 80, 10, 1, 'frost', false),
  (92, 'KVAZAR SOYASI',       'Yorug''lik Qotili',          930,370000, 93, '🌑', 'Afsona',    'Yulduzlar portlashidan tug''ilgan chaqqon soya.', 75, 85, 10, 2, 'shadow', false),
  (93, 'ABADIY RITSAR',       'Koinot Suyagi',              945,385000, 94, '💀', 'Afsona',    'Ming yillik yulduz jangchilarining eng kuchlisi.', 75, 90, 10, 3, 'bone', false),
  (94, 'GALAKTIKA ARSLONI',   'Supernova Yirtqichi',        960,400000, 95, '🦁', 'Afsona',    'Chidamlilik va tezlikni so''nggi chegarasigacha sinaydi.', 74, 95, 10, 4, 'beast', false),
  (95, 'SAMO IMPERATORI',     'Yulduzlar Generali',         975,420000, 96, '⚔️', 'Afsona',    'Butun koinot arenalarining mag''lub bo''lmagan sardori.', 74, 102, 10, 5, 'warlord', false),
  (96, 'NEYTRON KOLOSSI',     'Gravitatsiya Dev',           990,440000, 96, '🗿', 'Afsona',    'Cheksiz og''irlik bilan to''ldirilgan so''nggi qalqon.', 75, 110, 10, 6, 'golem', false),
  (97, 'PULSAR HUKMDORI',     'Koinot Chaqmog''i',         1010,465000, 97, '⚡', 'Afsona',    'Har soniyada yorug''lik to''lqinlarini tarqatadi.', 75, 118, 10, 7, 'storm', false),
  (98, 'ASTRA AJDARHO',       'Yulduzlar Qanoti',          1030,495000, 98, '🐉', 'Afsona',    'Oliy Imperatorning so''nggi qo''riqchi ajdarhosi.', 76, 128, 10, 8, 'dragon', false),
  (99, 'MUTLAQ TITAN',        '100-Sinov Ostonasi',        1050,530000, 99, '💪', 'Afsona',    'Oliy Afsona darajasidan oldingi eng buyuk jang.', 78, 140, 10, 9, 'titan', false),
  (100,'OLIY IMPERATOR',      'Pushup Legends · 100-Boss', 1080,650000,100, '👑', 'Afsona',    '10 xarita va 100 bossning eng oliy cho''qqisi! Yeng — bepul sanduq va mutlaq afsona maqomi!', 85, 260, 10, 10, 'void', true)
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
-- 2. TIGHTEN WELCOME BONUS (100 -> 25 YADRO) — future claims only
-- =====================================================================
insert into public.app_config (key, int_value)
values ('welcome_bonus_yadro', 25)
on conflict (key) do update set int_value = 25;

create or replace function public.claim_welcome_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_amount integer := 25;
  v_awarded boolean := false;
  v_wallet public.wallets%rowtype;
begin
  if v_id is null then
    raise exception 'unauthenticated';
  end if;

  select coalesce(int_value, 25) into v_amount
    from public.app_config where key = 'welcome_bonus_yadro';

  v_awarded := public.award_currency(
    v_id,
    greatest(0, v_amount),
    'welcome_bonus',
    'welcome:' || v_id::text
  );

  select * into v_wallet from public.wallets where user_id = v_id;

  return jsonb_build_object(
    'awarded', v_awarded,
    'amount', case when v_awarded then v_amount else 0 end,
    'balance', coalesce(v_wallet.balance, 0),
    'earned_balance', coalesce(v_wallet.earned_balance, 0),
    'bonus_balance', coalesce(v_wallet.bonus_balance, 0),
    'purchased_balance', coalesce(v_wallet.purchased_balance, 0),
    'locked_balance', coalesce(v_wallet.locked_balance, 0),
    'refundable_balance', coalesce(v_wallet.refundable_balance, 0)
  );
end;
$$;
revoke execute on function public.claim_welcome_bonus() from public, anon;
grant execute on function public.claim_welcome_bonus() to authenticated;

-- =====================================================================
-- 3. TIGHTEN DAILY LOGIN REWARD CURVE (365 DAYS)
-- =====================================================================
update public.daily_reward_config
set reward_amount = case day_number
  when 7   then 25
  when 14  then 45
  when 30  then 100
  when 60  then 180
  when 100 then 300
  when 180 then 500
  when 365 then 1500
  else least(12, (2 + floor((day_number - 1) / 45.0)::integer) + case when day_number % 5 = 0 then 3 when day_number % 3 = 0 then 1 else 0 end)
end;

-- =====================================================================
-- 4. TIGHTEN YADRO PAYOUTS INSIDE DROP CHESTS
-- =====================================================================
update public.drop_rewards
   set amount = case
     when drop_id = 'chest_common' and rarity = 'C' then 8
     when drop_id = 'chest_common' and rarity = 'B' then 18
     when drop_id = 'chest_common' and rarity = 'A' then 35
     when drop_id = 'chest_elite'  and rarity = 'C' then 15
     when drop_id = 'chest_elite'  and rarity = 'B' then 30
     when drop_id = 'chest_elite'  and rarity = 'A' then 65
     when drop_id = 'chest_elite'  and rarity = 'S' then 120
     when drop_id = 'chest_mythic_event' and rarity = 'B' then 45
     when drop_id = 'chest_mythic_event' and rarity = 'S' then 200
     when drop_id = 'chest_mythic_event' and rarity = 'SS' then 450
     else amount
   end,
   name = case
     when drop_id = 'chest_common' and rarity = 'C' then '8 YADRO'
     when drop_id = 'chest_common' and rarity = 'B' then '18 YADRO'
     when drop_id = 'chest_common' and rarity = 'A' then '35 YADRO'
     when drop_id = 'chest_elite'  and rarity = 'C' then '15 YADRO'
     when drop_id = 'chest_elite'  and rarity = 'B' then '30 YADRO'
     when drop_id = 'chest_elite'  and rarity = 'A' then '65 YADRO'
     when drop_id = 'chest_elite'  and rarity = 'S' then '120 YADRO'
     when drop_id = 'chest_mythic_event' and rarity = 'B' then '45 YADRO'
     when drop_id = 'chest_mythic_event' and rarity = 'S' then '200 YADRO'
     when drop_id = 'chest_mythic_event' and rarity = 'SS' then '450 YADRO'
     else name
   end
 where reward_type = 'yadro';

-- =====================================================================
-- 5. FREE DROP CHEST ON EVERY REALM / MAP CLEAR (idempotent, 1 per map)
-- =====================================================================
create or replace function public.claim_realm_drop(p_realm_id integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_final_boss_id integer;
  v_completed integer[];
  v_key text;
  v_existing public.drop_history%rowtype;
  v_drop_id text;
  v_drop public.drop_configs%rowtype;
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
  v_new_balance bigint := 0;
  v_new_coins bigint := 0;
  v_item_key text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_realm_id is null or p_realm_id < 1 or p_realm_id > 10 then
    raise exception 'invalid_realm_id';
  end if;

  v_key := 'realm_clear_' || p_realm_id::text;

  -- Idempotent replay check (strictly 1 free chest per realm per account)
  select * into v_existing
    from public.drop_history
   where user_id = v_uid and idempotency_key = v_key
   limit 1;
  if found then
    return jsonb_build_object(
      'ok', true,
      'idempotent_replay', true,
      'history_id', v_existing.id,
      'drop_id', v_existing.drop_id,
      'reward_id', v_existing.reward_id,
      'rarity', v_existing.rarity,
      'reward_type', v_existing.reward_type,
      'reward_name', v_existing.reward_name,
      'reward_amount', v_existing.reward_amount,
      'cost_currency', 'free_event',
      'cost_amount', 0
    );
  end if;

  -- Verify realm final boss is actually completed in profiles.completed
  select id into v_final_boss_id
    from public.bosses
   where realm_id = p_realm_id and is_realm_boss = true
   order by stage desc
   limit 1;

  if v_final_boss_id is null then
    raise exception 'realm_boss_not_found';
  end if;

  select coalesce(completed, array[]::integer[]) into v_completed
    from public.profiles
   where id = v_uid;

  if not (v_final_boss_id = any(v_completed)) then
    raise exception 'realm_not_cleared';
  end if;

  -- Pick chest tier by realm difficulty
  v_drop_id := case
    when p_realm_id >= 8 then 'chest_mythic_event'
    when p_realm_id >= 4 then 'chest_elite'
    else 'chest_common'
  end;

  select * into v_drop from public.drop_configs where id = v_drop_id and active = true;
  if not found then
    select * into v_drop from public.drop_configs where active = true order by sort_order limit 1;
  end if;
  if not found then
    raise exception 'drop_not_found';
  end if;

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

  -- Grant reward atomically (no currency charged for realm-clear drop)
  select coalesce(balance, 0), coalesce(coins_balance, 0)
    into v_new_balance, v_new_coins
    from public.wallets
   where user_id = v_uid;

  if v_reward.reward_type = 'yadro' and v_reward.amount > 0 then
    perform public.award_currency(v_uid, v_reward.amount, 'drop_reward', v_key);
    select coalesce(balance, 0) into v_new_balance from public.wallets where user_id = v_uid;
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
    'source', 'realm_clear',
    'realm_id', p_realm_id,
    'total_weight', v_total_w,
    'commitment', encode(digest(v_uid::text || ':' || v_key || ':' || v_reward.id::text || ':' || now()::text, 'sha256'), 'hex')
  );

  insert into public.drop_history (
    user_id, drop_id, reward_id, rarity, reward_type, reward_name, reward_amount,
    shop_item_id, cost_currency, cost_amount, idempotency_key, rng_proof
  ) values (
    v_uid, v_drop.id, v_reward.id, v_reward.rarity, v_reward.reward_type, v_reward.name,
    v_reward.amount, v_reward.shop_item_id, 'free_event', 0, v_key, v_proof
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
    'cost_currency', 'free_event',
    'cost_amount', 0,
    'balance', v_new_balance,
    'coins_balance', v_new_coins,
    'rng_proof', v_proof
  );
end;
$$;
revoke execute on function public.claim_realm_drop(integer) from public, anon;
grant execute on function public.claim_realm_drop(integer) to authenticated;
