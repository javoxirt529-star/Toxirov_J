import type { ShopItem } from './shop';
import type { SkinConfig } from './skinRender';

export const DEFAULT_SKIN_CONFIG: SkinConfig = {
  stroke: '#FF5C1A',
  strokeWidth: 4,
  glow: 10,
  glowColor: 'rgba(255,92,26,0.7)',
  jointColor: '#FFB46B',
  jointRadius: 5,
  animation: 'pulse'
};

/** 16 signature skins matching production Supabase IDs */
const CORE_SKINS: ShopItem[] = [
  { id: 1, kind: 'skeleton_skin', name: 'STANDART OLOV', description: 'Asosiy jangchi skeleti — toza va yorqin.', rarity: 'Oddiy', price: 0, config: DEFAULT_SKIN_CONFIG, sort_order: 1 },
  { id: 15, kind: 'skeleton_skin', name: 'TUMAN SHERI', description: 'Tuman ichidan kelgan sovuq po‘lat chiziqlar.', rarity: 'Noyob', price: 70, config: { stroke: '#CBD5E1', strokeWidth: 4, glow: 6, glowColor: 'rgba(203,213,225,0.5)', jointColor: '#E2E8F0', jointRadius: 5, particles: { type: 'snow', count: 8, color: '#F1F5F9' } }, sort_order: 2 },
  { id: 18, kind: 'skeleton_skin', name: 'MUZ KRISTALLI', description: 'Kristall qirrali muz nuri effekti.', rarity: 'Noyob', price: 80, config: { stroke: '#67E8F9', strokeWidth: 4, glow: 10, glowColor: 'rgba(103,232,249,0.6)', jointColor: '#A5F3FC', jointRadius: 5, jointShape: 'diamond', particles: { type: 'snow', count: 10, color: '#CFFAFE' } }, sort_order: 3 },
  { id: 24, kind: 'skeleton_skin', name: 'OLOV-QIZIL', description: 'Qizil cho‘g‘li jangovar skelet.', rarity: 'Noyob', price: 50, config: { stroke: '#EF4444', strokeWidth: 4, glow: 8, glowColor: 'rgba(239,68,68,0.7)', jointColor: '#FCA5A5', jointRadius: 5, animation: 'pulse' }, sort_order: 4 },
  { id: 25, kind: 'skeleton_skin', name: 'OLOV-KOK', description: 'Moviy plazma konturi.', rarity: 'Noyob', price: 50, config: { stroke: '#3B82F6', strokeWidth: 4, glow: 8, glowColor: 'rgba(59,130,246,0.7)', jointColor: '#93C5FD', jointRadius: 5, animation: 'pulse' }, sort_order: 5 },
  { id: 13, kind: 'skeleton_skin', name: 'NEON YOMG‘IR', description: 'Glitch effektli yashil impuls.', rarity: 'Epik', price: 150, config: { stroke: '#10B981', strokeWidth: 4, glow: 16, glowColor: 'rgba(16,185,129,0.8)', jointColor: '#6EE7B7', jointRadius: 5, animation: 'glitch', particles: { type: 'spark', count: 10, color: '#34D399' } }, sort_order: 6 },
  { id: 14, kind: 'skeleton_skin', name: 'ROBOT RUHI', description: 'Og‘ir metall va iz effekti.', rarity: 'Epik', price: 160, config: { stroke: '#94A3B8', strokeWidth: 5, glow: 8, glowColor: 'rgba(148,163,184,0.6)', jointColor: '#CBD5E1', jointRadius: 6, jointShape: 'diamond', trail: { length: 6, color: 'rgba(148,163,184,0.35)' } }, sort_order: 7 },
  { id: 28, kind: 'skeleton_skin', name: 'OLTIN OLOV', description: 'Qirollik oltin gradientli skelet.', rarity: 'Epik', price: 110, config: { stroke: '#F59E0B', strokeWidth: 4, glow: 10, glowColor: 'rgba(245,158,11,0.7)', jointColor: '#FCD34D', jointRadius: 5, animation: 'pulse', gradient: ['#F59E0B', '#FBBF24', '#FEF3C7'] }, sort_order: 8 },
  { id: 11, kind: 'skeleton_skin', name: 'KOSMIK CHANG', description: 'Yulduz zarrachalari va kamalak to‘lqini.', rarity: 'Afsonaviy', price: 250, config: { stroke: '#A78BFA', strokeWidth: 4, glow: 12, glowColor: 'rgba(167,139,250,0.7)', jointColor: '#DDD6FE', jointRadius: 5, animation: 'rainbow', jointShape: 'star', particles: { type: 'star', count: 15, color: '#DDD6FE' }, trail: { length: 8, color: 'rgba(167,139,250,0.4)' } }, sort_order: 9 },
  { id: 16, kind: 'skeleton_skin', name: 'YULDUZ YOMG‘IRI', description: 'Osmon oltin yulduzlari bilan bezalgan.', rarity: 'Afsonaviy', price: 280, config: { stroke: '#FBBF24', strokeWidth: 4, glow: 12, glowColor: 'rgba(251,191,36,0.7)', jointColor: '#FDE68A', jointRadius: 5, jointShape: 'star', particles: { type: 'star', count: 18, color: '#FEF3C7' }, trail: { length: 10, color: 'rgba(251,191,36,0.35)' } }, sort_order: 10 },
  { id: 22, kind: 'skeleton_skin', name: 'OLOV QUSHI', description: 'Qaynoq olov uchqunlari va kuchli portlash.', rarity: 'Afsonaviy', price: 220, config: { stroke: '#F97316', strokeWidth: 5, glow: 12, glowColor: 'rgba(249,115,22,0.75)', jointColor: '#FDBA74', jointRadius: 6, animation: 'pulse', particles: { type: 'fire', count: 10, color: '#FBBF24' }, repBurst: { color: '#F97316', count: 14 } }, sort_order: 11 },
  { id: 12, kind: 'skeleton_skin', name: 'AJDAHO NAFASI', description: 'Battle Pass 500-daraja afsonaviy skin.', rarity: 'mythic', price: 600, config: { stroke: '#EF4444', strokeWidth: 5, glow: 14, glowColor: 'rgba(239,68,68,0.8)', jointColor: '#FCA5A5', jointRadius: 6, animation: 'wave', particles: { type: 'fire', count: 12, color: '#FBBF24' }, repBurst: { color: '#EF4444', count: 16 } }, sort_order: 12 },
  { id: 17, kind: 'skeleton_skin', name: 'OLOV FAVVORASI', description: 'Maksimal olov energiyasi va portlash.', rarity: 'mythic', price: 700, config: { stroke: '#FF5A1F', strokeWidth: 5, glow: 16, glowColor: 'rgba(255,90,31,0.85)', jointColor: '#FFB46B', jointRadius: 6, animation: 'rainbow', particles: { type: 'fire', count: 15, color: '#FBBF24' }, repBurst: { color: '#FF5A1F', count: 20 } }, sort_order: 13 },
  { id: 20, kind: 'skeleton_skin', name: 'KOSMIK NEBULA', description: 'Binafsha tumanlik va yulduzli iz.', rarity: 'mythic', price: 550, config: { stroke: '#C084FC', strokeWidth: 5, glow: 14, glowColor: 'rgba(192,132,252,0.75)', jointColor: '#E9D5FF', jointRadius: 6, animation: 'wave', gradient: ['#7C3AED', '#C084FC', '#F3E8FF'], particles: { type: 'star', count: 14, color: '#E9D5FF' }, trail: { length: 10, color: 'rgba(192,132,252,0.35)' } }, sort_order: 14 },
  { id: 37, kind: 'skeleton_skin', name: 'BAYRAM YORUG‘I', description: 'Cheklangan mavsumiy kolleksiya skini.', rarity: 'limited', price: 300, config: { stroke: '#FBBF24', strokeWidth: 5, glow: 14, glowColor: 'rgba(251,191,36,0.8)', jointColor: '#FDE68A', jointRadius: 6, animation: 'rainbow', jointShape: 'star', particles: { type: 'star', count: 20, color: '#FEF3C7' } }, available_until: new Date(Date.now() + 24 * 86400000).toISOString(), created_at: new Date().toISOString(), sort_order: 15 },
  { id: 40, kind: 'skeleton_skin', name: 'KOSMIK MAXSUS', description: 'Muddatli maxsus kolleksiya effekti.', rarity: 'limited', price: 400, config: { stroke: '#A78BFA', strokeWidth: 5, glow: 14, glowColor: 'rgba(167,139,250,0.75)', jointColor: '#DDD6FE', jointRadius: 6, animation: 'rainbow', gradient: ['#7C3AED', '#A78BFA', '#EDE9FE'], particles: { type: 'star', count: 16, color: '#DDD6FE' }, trail: { length: 12, color: 'rgba(167,139,250,0.4)' } }, available_until: new Date(Date.now() + 18 * 86400000).toISOString(), created_at: new Date().toISOString(), sort_order: 16 }
];

interface PaletteDef {
  prefix: string;
  stroke: string;
  joint: string;
  glow: string;
  grad: string[];
  particle: 'fire' | 'snow' | 'star' | 'spark';
}

const PALETTES: PaletteDef[] = [
  { prefix: 'OBSIDIAN', stroke: '#94A3B8', joint: '#E2E8F0', glow: 'rgba(148,163,184,0.55)', grad: ['#475569', '#CBD5E1'], particle: 'spark' },
  { prefix: 'CHO‘G‘', stroke: '#F97316', joint: '#FED7AA', glow: 'rgba(249,115,22,0.75)', grad: ['#EA580C', '#FACC15'], particle: 'fire' },
  { prefix: 'ZUMRAD', stroke: '#10B981', joint: '#A7F3D0', glow: 'rgba(16,185,129,0.7)', grad: ['#059669', '#6EE7B7'], particle: 'spark' },
  { prefix: 'MUZLIK', stroke: '#38BDF8', joint: '#BAE6FD', glow: 'rgba(56,189,248,0.7)', grad: ['#0284C7', '#E0F2FE'], particle: 'snow' },
  { prefix: 'QON', stroke: '#F43F5E', joint: '#FECDD3', glow: 'rgba(244,63,94,0.75)', grad: ['#BE123C', '#FB7185'], particle: 'fire' },
  { prefix: 'AMETIST', stroke: '#A855F7', joint: '#E9D5FF', glow: 'rgba(168,85,247,0.75)', grad: ['#7E22CE', '#D8B4FE'], particle: 'star' },
  { prefix: 'OLTIN', stroke: '#EAB308', joint: '#FEF08A', glow: 'rgba(234,179,8,0.75)', grad: ['#CA8A04', '#FEF08A'], particle: 'star' },
  { prefix: 'LAZURIT', stroke: '#60A5FA', joint: '#DBEAFE', glow: 'rgba(96,165,250,0.7)', grad: ['#2563EB', '#93C5FD'], particle: 'snow' },
  { prefix: 'VULQON', stroke: '#FB7185', joint: '#FDE68A', glow: 'rgba(251,113,133,0.8)', grad: ['#DC2626', '#F59E0B'], particle: 'fire' },
  { prefix: 'TOPAZ', stroke: '#FBBF24', joint: '#FFFBEB', glow: 'rgba(251,191,36,0.72)', grad: ['#D97706', '#FDE047'], particle: 'spark' },
  { prefix: 'YASHMA', stroke: '#22C55E', joint: '#BBF7D0', glow: 'rgba(34,197,94,0.7)', grad: ['#15803D', '#86EFAC'], particle: 'spark' },
  { prefix: 'KOBALT', stroke: '#818CF8', joint: '#E0E7FF', glow: 'rgba(129,140,248,0.75)', grad: ['#4F46E5', '#A5B4FC'], particle: 'star' }
];

const SUFFIXES: { label: string; desc: string; rarity: string; price: number; shape: SkinConfig['jointShape']; anim: SkinConfig['animation']; width: number; glow: number; trail: boolean; burst: boolean }[] = [
  { label: 'SOYA', desc: 'Yengil va vazmin jangovar kontur.', rarity: 'Oddiy', price: 35, shape: 'circle', anim: 'none', width: 4, glow: 7, trail: false, burst: false },
  { label: 'TEMIR', desc: 'Qattiq metall uslubidagi skelet.', rarity: 'Noyob', price: 75, shape: 'ring', anim: 'pulse', width: 4, glow: 10, trail: false, burst: false },
  { label: 'KRISTALL', desc: 'Qirrali olmos bo‘g‘imlar bilan bezalgan.', rarity: 'Noyob', price: 95, shape: 'diamond', anim: 'pulse', width: 4, glow: 12, trail: false, burst: true },
  { label: 'SHAMOL', desc: 'To‘lqinli harakat va yumshoq nur.', rarity: 'Epik', price: 165, shape: 'circle', anim: 'wave', width: 5, glow: 14, trail: true, burst: true },
  { label: 'IMPULS', desc: 'Glitch effektli zamonaviy energiya.', rarity: 'Epik', price: 195, shape: 'diamond', anim: 'glitch', width: 5, glow: 16, trail: true, burst: true },
  { label: 'QIROL', desc: 'Yulduzli bo‘g‘imlar va gradient nurlanish.', rarity: 'Afsonaviy', price: 320, shape: 'star', anim: 'wave', width: 5, glow: 18, trail: true, burst: true },
  { label: 'TITAN', desc: 'Afsonaviy qalin chiziqlar va kuchli portlash.', rarity: 'mythic', price: 640, shape: 'star', anim: 'rainbow', width: 6, glow: 20, trail: true, burst: true }
];

function buildExpandedCatalog(): ShopItem[] {
  const list: ShopItem[] = [...CORE_SKINS];
  let nextId = 101;
  let sortOrder = CORE_SKINS.length + 1;

  for (let p = 0; p < PALETTES.length; p++) {
    for (let s = 0; s < SUFFIXES.length; s++) {
      if (list.length >= 100) return list;
      const pal = PALETTES[p];
      const suf = SUFFIXES[s];
      const cfg: SkinConfig = {
        stroke: pal.stroke,
        strokeWidth: suf.width,
        glow: suf.glow,
        glowColor: pal.glow,
        jointColor: pal.joint,
        jointRadius: suf.width >= 5 ? 6 : 5,
        jointShape: suf.shape,
        animation: suf.anim,
        ...(s >= 3 ? { gradient: pal.grad } : {}),
        ...(s >= 2 ? { particles: { type: pal.particle, count: 6 + s * 2, color: pal.joint } } : {}),
        ...(suf.trail ? { trail: { length: 6 + s, color: pal.glow.replace(/0\.\d+\)/, '0.32)') } } : {}),
        ...(suf.burst ? { repBurst: { color: pal.stroke, count: 10 + s * 2 } } : {})
      };

      const isLimited = s === 6 && p % 3 === 0;
      list.push({
        id: nextId++,
        kind: 'skeleton_skin',
        name: `${pal.prefix} ${suf.label}`,
        description: suf.desc,
        rarity: isLimited ? 'limited' : suf.rarity,
        price: suf.price + p * 5,
        config: cfg,
        active: true,
        available_until: isLimited ? new Date(Date.now() + (7 + p) * 86400000).toISOString() : null,
        sort_order: sortOrder++
      });
    }
  }
  return list;
}

export const FULL_SKIN_CATALOG: ShopItem[] = buildExpandedCatalog();
