-- ============================================================
-- PUSHUP LEGENDS - Phase 15 stage 2: 30 new skins + admin_upsert_item
-- Idempotent (on conflict do update). Run after phase15_stage1.sql.
-- ============================================================

-- ---------- admin_upsert_item RPC ----------
create or replace function public.admin_upsert_item(
  p_id integer,
  p_name text,
  p_kind text default 'skeleton_skin',
  p_description text default '',
  p_rarity text default 'Oddiy',
  p_price integer default 0,
  p_config jsonb default '{}'::jsonb,
  p_active boolean default true,
  p_available_until timestamptz default null,
  p_sort_order integer default 0
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare v_admin uuid := auth.uid();
begin
  if v_admin is null then raise exception 'no_auth'; end if;
  if not public.is_caller_admin() then raise exception 'not_admin'; end if;
  if p_rarity not in ('Oddiy','Noyob','Epik','Afsonaviy','mythic','limited') then raise exception 'bad_rarity'; end if;
  if p_kind not in ('skeleton_skin','profile_frame','counter_style','sound') then raise exception 'bad_kind'; end if;
  insert into public.shop_items (id, kind, name, description, rarity, price, config, active, available_until, sort_order)
  values (p_id, p_kind, p_name, p_description, p_rarity, p_price, p_config, p_active, p_available_until, p_sort_order)
  on conflict (id) do update set
    kind = excluded.kind,
    name = excluded.name,
    description = excluded.description,
    rarity = excluded.rarity,
    price = excluded.price,
    config = excluded.config,
    active = excluded.active,
    available_until = excluded.available_until,
    sort_order = excluded.sort_order;
  insert into public.admin_log (admin_id, action, target_item_id, details)
  values (v_admin, 'upsert_item', p_id, p_name);
  return jsonb_build_object('ok', true, 'id', p_id);
end;
$$;
grant execute on function public.admin_upsert_item(integer, text, text, text, text, integer, jsonb, boolean, timestamptz, integer) to authenticated;
grant select, insert, update, delete on public.shop_items to service_role;
grant select, insert, update, delete on public.admin_log to service_role;

-- ---------- 30 new skins (ids 11-40) ----------
-- EFFECT skins (13): particles, trail, burst, new animations
-- COLOR VARIANT skins (13): Olov + Muz themes in multiple colors
-- LIMITED skins (4): available_until = 30 days

insert into public.shop_items (id, kind, name, description, rarity, price, config, active, sort_order, available_until) values
  -- EFFECT (11-23)
  (11,'skeleton_skin','KOSMIK CHANG','Kosmos changidan toquilgan yaltiroq skelet.','Afsonaviy',250,
    '{"stroke":"#a78bfa","strokeWidth":4,"glow":12,"glowColor":"rgba(167,139,250,0.7)","jointColor":"#ddd6fe","jointRadius":5,"animation":"rainbow","jointShape":"star","particles":{"type":"star","count":15,"color":"#ddd6fe"},"trail":{"length":8,"color":"rgba(167,139,250,0.4)"}}'::jsonb, true, 11, null),
  (12,'skeleton_skin','AJDAHO NAFASI','Ajdaho nafasi bilan yonuvchi skelet.','mythic',600,
    '{"stroke":"#ef4444","strokeWidth":5,"glow":14,"glowColor":"rgba(239,68,68,0.7)","jointColor":"#fca5a5","jointRadius":6,"animation":"wave","particles":{"type":"fire","count":12,"color":"#fbbf24"},"repBurst":{"color":"#ef4444","count":16}}'::jsonb, true, 12, null),
  (13,'skeleton_skin','NEON YOMGIR','Shahar neonlari yomgiri ostida.','Epik',150,
    '{"stroke":"#10b981","strokeWidth":4,"glow":16,"glowColor":"rgba(16,185,129,0.8)","jointColor":"#6ee7b7","jointRadius":5,"animation":"glitch","particles":{"type":"spark","count":10,"color":"#34d399"}}'::jsonb, true, 13, null),
  (14,'skeleton_skin','ROBOT RUHI','Metall robot skeleti.','Epik',160,
    '{"stroke":"#94a3b8","strokeWidth":5,"glow":8,"glowColor":"rgba(148,163,184,0.6)","jointColor":"#cbd5e1","jointRadius":6,"jointShape":"diamond","trail":{"length":6,"color":"rgba(148,163,184,0.3)"}}'::jsonb, true, 14, null),
  (15,'skeleton_skin','TUMAN SHERI','Tuman ichidan kelgan sher.','Noyob',70,
    '{"stroke":"#cbd5e1","strokeWidth":4,"glow":6,"glowColor":"rgba(203,213,225,0.5)","jointColor":"#e2e8f0","jointRadius":5,"particles":{"type":"snow","count":8,"color":"#f1f5f9"}}'::jsonb, true, 15, null),
  (16,'skeleton_skin','YULDIZ YOMGIRI','Osmon yulduzlari yomgiri.','Afsonaviy',280,
    '{"stroke":"#fbbf24","strokeWidth":4,"glow":12,"glowColor":"rgba(251,191,36,0.7)","jointColor":"#fde68a","jointRadius":5,"jointShape":"star","particles":{"type":"star","count":18,"color":"#fef3c7"},"trail":{"length":10,"color":"rgba(251,191,36,0.3)"}}'::jsonb, true, 16, null),
  (17,'skeleton_skin','OLOV FAVVORASI','Olov favvorasi skeleti.','mythic',700,
    '{"stroke":"#ff5a1f","strokeWidth":5,"glow":16,"glowColor":"rgba(255,90,31,0.8)","jointColor":"#ffb46b","jointRadius":6,"animation":"rainbow","particles":{"type":"fire","count":15,"color":"#fbbf24"},"repBurst":{"color":"#ff5a1f","count":20}}'::jsonb, true, 17, null),
  (18,'skeleton_skin','MUZ KRISTALLI','Muz kristallari skeleti.','Noyob',80,
    '{"stroke":"#67e8f9","strokeWidth":4,"glow":10,"glowColor":"rgba(103,232,249,0.6)","jointColor":"#a5f3fc","jointRadius":5,"jointShape":"diamond","particles":{"type":"snow","count":10,"color":"#cffafe"}}'::jsonb, true, 18, null),
  (19,'skeleton_skin','CHAQMOQ BURJI','Chaqmoq burji skeleti.','Epik',140,
    '{"stroke":"#60a5fa","strokeWidth":5,"glow":14,"glowColor":"rgba(96,165,250,0.8)","jointColor":"#93c5fd","jointRadius":6,"animation":"glitch","jointShape":"ring","particles":{"type":"spark","count":12,"color":"#dbeafe"}}'::jsonb, true, 19, null),
  (20,'skeleton_skin','KOSMIK NEBULA','Kosmik nebula skeleti.','mythic',550,
    '{"stroke":"#c084fc","strokeWidth":5,"glow":14,"glowColor":"rgba(192,132,252,0.7)","jointColor":"#e9d5ff","jointRadius":6,"animation":"wave","gradient":["#7c3aed","#c084fc","#f3e8ff"],"particles":{"type":"star","count":14,"color":"#e9d5ff"},"trail":{"length":10,"color":"rgba(192,132,252,0.3)"}}'::jsonb, true, 20, null),
  (21,'skeleton_skin','SHAHAR NEON','Tungi shahar neon skeleti.','Epik',130,
    '{"stroke":"#f472b6","strokeWidth":4,"glow":14,"glowColor":"rgba(244,114,182,0.7)","jointColor":"#fbcfe8","jointRadius":5,"animation":"glitch","gradient":["#ec4899","#f472b6","#fce7f3"],"particles":{"type":"spark","count":10,"color":"#fbcfe8"}}'::jsonb, true, 21, null),
  (22,'skeleton_skin','OLOV QUSHI','Olov qushi skeleti.','Afsonaviy',220,
    '{"stroke":"#f97316","strokeWidth":5,"glow":12,"glowColor":"rgba(249,115,22,0.7)","jointColor":"#fdba74","jointRadius":6,"animation":"pulse","particles":{"type":"fire","count":10,"color":"#fbbf24"},"repBurst":{"color":"#f97316","count":14}}'::jsonb, true, 22, null),
  (23,'skeleton_skin','VAQT GAROIBI','Vaqt garoibi skeleti.','mythic',500,
    '{"stroke":"#22d3ee","strokeWidth":5,"glow":14,"glowColor":"rgba(34,211,238,0.7)","jointColor":"#a5f3fc","jointRadius":6,"animation":"rainbow","jointShape":"star","trail":{"length":12,"color":"rgba(34,211,238,0.4)"}}'::jsonb, true, 23, null),
  -- COLOR VARIANTS - Olov theme (24-29)
  (24,'skeleton_skin','OLOV-QIZIL','Qizil olov varianti.','Noyob',50,
    '{"stroke":"#ef4444","strokeWidth":4,"glow":8,"glowColor":"rgba(239,68,68,0.7)","jointColor":"#fca5a5","jointRadius":5,"animation":"pulse"}'::jsonb, true, 24, null),
  (25,'skeleton_skin','OLOV-KOK','Kok olov varianti.','Noyob',50,
    '{"stroke":"#3b82f6","strokeWidth":4,"glow":8,"glowColor":"rgba(59,130,246,0.7)","jointColor":"#93c5fd","jointRadius":5,"animation":"pulse"}'::jsonb, true, 25, null),
  (26,'skeleton_skin','OLOV-YASHIL','Yashil olov varianti.','Noyob',50,
    '{"stroke":"#22c55e","strokeWidth":4,"glow":8,"glowColor":"rgba(34,197,94,0.7)","jointColor":"#86efac","jointRadius":5,"animation":"pulse"}'::jsonb, true, 26, null),
  (27,'skeleton_skin','OLOV-BINAFSHA','Binafsha olov varianti.','Noyob',60,
    '{"stroke":"#a855f7","strokeWidth":4,"glow":8,"glowColor":"rgba(168,85,247,0.7)","jointColor":"#d8b4fe","jointRadius":5,"animation":"pulse"}'::jsonb, true, 27, null),
  (28,'skeleton_skin','OLOV-OLTI','Oltin olov varianti.','Epik',110,
    '{"stroke":"#f59e0b","strokeWidth":4,"glow":10,"glowColor":"rgba(245,158,11,0.7)","jointColor":"#fcd34d","jointRadius":5,"animation":"pulse","gradient":["#f59e0b","#fbbf24","#fef3c7"]}'::jsonb, true, 28, null),
  (29,'skeleton_skin','OLOV-OQ','Oq olov varianti.','Noyob',50,
    '{"stroke":"#e5e7eb","strokeWidth":4,"glow":8,"glowColor":"rgba(229,231,235,0.7)","jointColor":"#f3f4f6","jointRadius":5,"animation":"pulse"}'::jsonb, true, 29, null),
  -- COLOR VARIANTS - Muz theme (30-35)
  (30,'skeleton_skin','MUZ-QIZIL','Qizil muz varianti.','Noyob',50,
    '{"stroke":"#f87171","strokeWidth":4,"glow":8,"glowColor":"rgba(248,113,113,0.6)","jointColor":"#fca5a5","jointRadius":5,"jointShape":"diamond","animation":"pulse"}'::jsonb, true, 30, null),
  (31,'skeleton_skin','MUZ-KOK','Kok muz varianti.','Noyob',50,
    '{"stroke":"#60a5fa","strokeWidth":4,"glow":8,"glowColor":"rgba(96,165,250,0.6)","jointColor":"#93c5fd","jointRadius":5,"jointShape":"diamond","animation":"pulse"}'::jsonb, true, 31, null),
  (32,'skeleton_skin','MUZ-YASHIL','Yashil muz varianti.','Noyob',50,
    '{"stroke":"#4ade80","strokeWidth":4,"glow":8,"glowColor":"rgba(74,222,128,0.6)","jointColor":"#86efac","jointRadius":5,"jointShape":"diamond","animation":"pulse"}'::jsonb, true, 32, null),
  (33,'skeleton_skin','MUZ-BINAFSHA','Binafsha muz varianti.','Noyob',60,
    '{"stroke":"#c084fc","strokeWidth":4,"glow":8,"glowColor":"rgba(192,132,252,0.6)","jointColor":"#d8b4fe","jointRadius":5,"jointShape":"diamond","animation":"pulse"}'::jsonb, true, 33, null),
  (34,'skeleton_skin','MUZ-OLTI','Oltin muz varianti.','Epik',110,
    '{"stroke":"#fbbf24","strokeWidth":4,"glow":10,"glowColor":"rgba(251,191,36,0.6)","jointColor":"#fde68a","jointRadius":5,"jointShape":"diamond","animation":"pulse","gradient":["#f59e0b","#fbbf24","#fef3c7"]}'::jsonb, true, 34, null),
  (35,'skeleton_skin','MUZ-OQ','Oq muz varianti.','Noyob',50,
    '{"stroke":"#f1f5f9","strokeWidth":4,"glow":8,"glowColor":"rgba(241,245,249,0.6)","jointColor":"#ffffff","jointRadius":5,"jointShape":"diamond","animation":"pulse"}'::jsonb, true, 35, null),
  (36,'skeleton_skin','YASHIL NEON','Yashil neon varianti.','Noyob',45,
    '{"stroke":"#34d399","strokeWidth":4,"glow":12,"glowColor":"rgba(52,211,153,0.8)","jointColor":"#a7f3d0","jointRadius":5,"animation":"pulse"}'::jsonb, true, 36, null),
  -- LIMITED (37-40) - available_until = 30 days from now
  (37,'skeleton_skin','BAYRAM YORIQI','Bayram yoriqi skeleti. Muddatli.','limited',300,
    '{"stroke":"#fbbf24","strokeWidth":5,"glow":14,"glowColor":"rgba(251,191,36,0.8)","jointColor":"#fde68a","jointRadius":6,"animation":"rainbow","jointShape":"star","particles":{"type":"star","count":20,"color":"#fef3c7"}}'::jsonb, true, 37, now() + interval '30 days'),
  (38,'skeleton_skin','YANGI YIL SIRRI','Yangi yil sirri skeleti. Muddatli.','limited',350,
    '{"stroke":"#22d3ee","strokeWidth":5,"glow":14,"glowColor":"rgba(34,211,238,0.7)","jointColor":"#a5f3fc","jointRadius":6,"jointShape":"star","particles":{"type":"snow","count":18,"color":"#f1f5f9"},"trail":{"length":10,"color":"rgba(34,211,238,0.4)"}}'::jsonb, true, 38, now() + interval '30 days'),
  (39,'skeleton_skin','SEVGILI RAMKA','Sevgili ramka skeleti. Muddatli.','limited',200,
    '{"stroke":"#f472b6","strokeWidth":5,"glow":12,"glowColor":"rgba(244,114,182,0.7)","jointColor":"#fbcfe8","jointRadius":6,"animation":"pulse","particles":{"type":"spark","count":12,"color":"#fce7f3"}}'::jsonb, true, 39, now() + interval '30 days'),
  (40,'skeleton_skin','KOSMIK MAXSUS','Kosmik maxsus skelet. Muddatli.','limited',400,
    '{"stroke":"#a78bfa","strokeWidth":5,"glow":14,"glowColor":"rgba(167,139,250,0.7)","jointColor":"#ddd6fe","jointRadius":6,"animation":"rainbow","gradient":["#7c3aed","#a78bfa","#ede9fe"],"particles":{"type":"star","count":16,"color":"#ddd6fe"},"trail":{"length":12,"color":"rgba(167,139,250,0.4)"}}'::jsonb, true, 40, now() + interval '30 days')
on conflict (id) do update set
  kind = excluded.kind,
  name = excluded.name,
  description = excluded.description,
  rarity = excluded.rarity,
  price = excluded.price,
  config = excluded.config,
  active = excluded.active,
  sort_order = excluded.sort_order,
  available_until = excluded.available_until;
