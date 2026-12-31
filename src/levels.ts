const bossShadowImg = new URL('./assets/images/boss_shadow_tier_1797834632204.jpg', import.meta.url).href;
const bossGolemImg = new URL('./assets/images/boss_iron_golem_1797834629880.jpg', import.meta.url).href;
const bossDragonImg = new URL('./assets/images/boss_dragon_lord_1797834632497.jpg', import.meta.url).href;
const bossTitanImg = new URL('./assets/images/boss_ultimate_titan_1797834633256.jpg', import.meta.url).href;
const bossFrostImg = new URL('./assets/images/boss_frost_monarch_1797837681838.jpg', import.meta.url).href;
const bossStormImg = new URL('./assets/images/boss_storm_reaper_1797837681241.jpg', import.meta.url).href;
const bossWarlordImg = new URL('./assets/images/boss_blood_warlord_1797837679662.jpg', import.meta.url).href;
const bossBoneImg = new URL('./assets/images/boss_bone_knight_1797837702924.jpg', import.meta.url).href;
const bossBeastImg = new URL('./assets/images/boss_obsidian_beast_1797837703167.jpg', import.meta.url).href;
const bossVoidImg = new URL('./assets/images/boss_void_emperor_1797837703469.jpg', import.meta.url).href;

const mapEmberImg = new URL('./assets/images/map_ember_valley_1797837678973.jpg', import.meta.url).href;
const mapFrostImg = new URL('./assets/images/map_frost_citadel_1797837680073.jpg', import.meta.url).href;
const mapStormImg = new URL('./assets/images/map_storm_throne_1797837678492.jpg', import.meta.url).href;
const mapBloodDesertImg = new URL('./assets/images/map_blood_desert_1797838647776.jpg', import.meta.url).href;
const mapEternityGateImg = new URL('./assets/images/map_eternity_gate_1797838647374.jpg', import.meta.url).href;

const heroBackdropImg = new URL('./assets/images/hero_arena_backdrop_1797834631521.jpg', import.meta.url).href;
const authKeyArtImg = new URL('./assets/images/auth_key_art_1797834633867.jpg', import.meta.url).href;

export const MAX_LEVEL = 100;
export const PUSHUP_XP = 5;
export const WELCOME_BONUS_YADRO = 25;

export function xpToNext(level: number): number {
  return 100 + (level - 1) * 50;
}

export function totalXpForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return 100 * n + 25 * n * (n - 1);
}

export interface LevelInfo {
  level: number;
  current: number;
  needed: number;
  progress: number;
  maxed: boolean;
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Math.max(0, xp);
  let level = 1;
  while (level < MAX_LEVEL && safeXp >= totalXpForLevel(level + 1)) {
    level++;
  }
  const maxed = level >= MAX_LEVEL;
  const needed = xpToNext(level);
  const base = totalXpForLevel(level);
  const current = maxed ? needed : Math.max(0, safeXp - base);
  const progress = maxed ? 100 : Math.min(100, (current / needed) * 100);
  return { level, current, needed, progress, maxed };
}

export interface Rank {
  title: string;
  tier: string;
  accent: string;
}

interface RankDef extends Rank {
  minLevel: number;
}

const RANKS: RankDef[] = [
  { minLevel: 1, title: 'Yangi Jangchi', tier: 'I', accent: '#9CA3AF' },
  { minLevel: 5, title: 'Jangchi', tier: 'II', accent: '#60A5FA' },
  { minLevel: 10, title: 'Kuchli Jangchi', tier: 'III', accent: '#34D399' },
  { minLevel: 15, title: 'Usta', tier: 'IV', accent: '#FBBF24' },
  { minLevel: 20, title: 'Qahramon', tier: 'V', accent: '#FB923C' },
  { minLevel: 25, title: 'Chempion', tier: 'VI', accent: '#F97316' },
  { minLevel: 30, title: 'Afsonaviy', tier: 'VII', accent: '#A78BFA' },
  { minLevel: 35, title: 'Titan', tier: 'VIII', accent: '#F43F5E' },
  { minLevel: 40, title: 'Ustoz', tier: 'IX', accent: '#EC4899' },
  { minLevel: 45, title: 'Shoh', tier: 'X', accent: '#EAB308' },
  { minLevel: 50, title: 'Afsona', tier: 'XI', accent: '#FF5C1A' },
  { minLevel: 60, title: 'Temir Hukmdor', tier: 'XII', accent: '#FB7185' },
  { minLevel: 70, title: 'Yulduz Sarkardasi', tier: 'XIII', accent: '#38BDF8' },
  { minLevel: 80, title: 'Koinot Ustasi', tier: 'XIV', accent: '#C084FC' },
  { minLevel: 90, title: 'Abadiyat Shohi', tier: 'XV', accent: '#FACC15' },
  { minLevel: 100, title: 'Pushup Afsonasi', tier: 'S++', accent: '#22C55E' }
];

export function getRank(level: number): Rank {
  let chosen: RankDef = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) chosen = r;
  }
  return { title: chosen.title, tier: chosen.tier, accent: chosen.accent };
}

export interface RankProgress {
  current: Rank;
  next: Rank | null;
  tierIndex: number;
  totalTiers: number;
  minLevel: number;
  nextMinLevel: number | null;
  levelsToNext: number;
  progressPct: number;
}

export function getRankProgress(level: number): RankProgress {
  const safeLevel = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (safeLevel >= RANKS[i].minLevel) idx = i;
  }
  const cur = RANKS[idx];
  const nxt = idx + 1 < RANKS.length ? RANKS[idx + 1] : null;
  const span = nxt ? Math.max(1, nxt.minLevel - cur.minLevel) : 1;
  const progressPct = nxt ? Math.max(0, Math.min(100, ((safeLevel - cur.minLevel) / span) * 100)) : 100;
  return {
    current: { title: cur.title, tier: cur.tier, accent: cur.accent },
    next: nxt ? { title: nxt.title, tier: nxt.tier, accent: nxt.accent } : null,
    tierIndex: idx + 1,
    totalTiers: RANKS.length,
    minLevel: cur.minLevel,
    nextMinLevel: nxt ? nxt.minLevel : null,
    levelsToNext: nxt ? Math.max(0, nxt.minLevel - safeLevel) : 0,
    progressPct
  };
}

export type Difficulty = 'Oson' | "O'rta" | 'Qiyin' | 'Ekstremal' | 'Afsona';

export type BossArtKey =
  | 'shadow'
  | 'bone'
  | 'beast'
  | 'warlord'
  | 'golem'
  | 'storm'
  | 'frost'
  | 'dragon'
  | 'void'
  | 'titan';

export interface DifficultyInfo {
  label: Difficulty;
  color: string;
  order: number;
  artTier: BossArtKey;
}

const DIFFICULTY_MAP: Record<Difficulty, DifficultyInfo> = {
  Oson: { label: 'Oson', color: '#4ADE80', order: 0, artTier: 'shadow' },
  "O'rta": { label: "O'rta", color: '#FACC15', order: 1, artTier: 'golem' },
  Qiyin: { label: 'Qiyin', color: '#FF7847', order: 2, artTier: 'dragon' },
  Ekstremal: { label: 'Ekstremal', color: '#F43F5E', order: 3, artTier: 'storm' },
  Afsona: { label: 'Afsona', color: '#EAB308', order: 4, artTier: 'void' }
};

export function getDifficulty(d: Difficulty): DifficultyInfo {
  return DIFFICULTY_MAP[d] ?? DIFFICULTY_MAP['Oson'];
}

export const DIFFICULTIES: Difficulty[] = ['Oson', "O'rta", 'Qiyin', 'Ekstremal', 'Afsona'];

export type RealmId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export interface ArenaRealm {
  id: RealmId;
  name: string;
  subtitle: string;
  rangeLabel: string;
  accent: string;
  glow: string;
  mapUrl: string;
  mapFilter?: string;
  unlockLevel: number;
  unlockPrevBossId: number | null;
  bossIds: number[];
}

export const REALMS: ArenaRealm[] = [
  {
    id: 1,
    name: 'Kul Vodiysi',
    subtitle: 'Olovli daryolar va temir qoyalar yurti',
    rangeLabel: '1–10',
    accent: '#FF5C1A',
    glow: 'rgba(255, 92, 26, 0.35)',
    mapUrl: mapEmberImg,
    unlockLevel: 1,
    unlockPrevBossId: null,
    bossIds: [1, 13, 2, 14, 3, 15, 16, 4, 17, 18]
  },
  {
    id: 2,
    name: "Muzlik Qal'asi",
    subtitle: 'Abadiy qor va rune bilan muhrlangan cho‘qqilar',
    rangeLabel: '11–20',
    accent: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.35)',
    mapUrl: mapFrostImg,
    unlockLevel: 8,
    unlockPrevBossId: 18,
    bossIds: [19, 5, 20, 21, 6, 22, 23, 7, 24, 25]
  },
  {
    id: 3,
    name: 'Chaqmoq Taxti',
    subtitle: 'Osmondagi qora qal’a va bo‘ron ko‘priklari',
    rangeLabel: '21–30',
    accent: '#C084FC',
    glow: 'rgba(192, 132, 252, 0.38)',
    mapUrl: mapStormImg,
    unlockLevel: 16,
    unlockPrevBossId: 25,
    bossIds: [8, 26, 9, 27, 28, 10, 29, 11, 30, 12]
  },
  {
    id: 4,
    name: "Qonli Cho'l",
    subtitle: 'Qizil qum bo‘roni va qadimiy obelisklar',
    rangeLabel: '31–40',
    accent: '#F43F5E',
    glow: 'rgba(244, 63, 94, 0.38)',
    mapUrl: mapBloodDesertImg,
    unlockLevel: 25,
    unlockPrevBossId: 12,
    bossIds: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40]
  },
  {
    id: 5,
    name: 'Abadiyat Darvozasi',
    subtitle: 'Yulduzlar portali va mutlaq iroda sinovi',
    rangeLabel: '41–50',
    accent: '#34D399',
    glow: 'rgba(52, 211, 153, 0.38)',
    mapUrl: mapEternityGateImg,
    unlockLevel: 35,
    unlockPrevBossId: 40,
    bossIds: [41, 42, 43, 44, 45, 46, 47, 48, 49, 50]
  },
  {
    id: 6,
    name: 'Zulmat Zindoni',
    subtitle: 'Binafsha tuman va soya legionlari qal’asi',
    rangeLabel: '51–60',
    accent: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.38)',
    mapUrl: mapStormImg,
    mapFilter: 'hue-rotate(38deg) saturate(1.18) contrast(1.06)',
    unlockLevel: 46,
    unlockPrevBossId: 50,
    bossIds: [51, 52, 53, 54, 55, 56, 57, 58, 59, 60]
  },
  {
    id: 7,
    name: 'Oltin Saroy',
    subtitle: 'Qadimiy imperatorlarning quyoshli maydoni',
    rangeLabel: '61–70',
    accent: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.38)',
    mapUrl: mapBloodDesertImg,
    mapFilter: 'hue-rotate(36deg) saturate(1.22) brightness(0.95)',
    unlockLevel: 58,
    unlockPrevBossId: 60,
    bossIds: [61, 62, 63, 64, 65, 66, 67, 68, 69, 70]
  },
  {
    id: 8,
    name: "Zumrad O'rmon",
    subtitle: 'Yashil chaqmoq va ruhlar bilan to‘la o‘rmon',
    rangeLabel: '71–80',
    accent: '#10B981',
    glow: 'rgba(16, 185, 129, 0.38)',
    mapUrl: mapFrostImg,
    mapFilter: 'hue-rotate(-45deg) saturate(1.28)',
    unlockLevel: 70,
    unlockPrevBossId: 70,
    bossIds: [71, 72, 73, 74, 75, 76, 77, 78, 79, 80]
  },
  {
    id: 9,
    name: 'Vulkan Tubi',
    subtitle: 'Qizil magma qozoni va olovli titanlar yurti',
    rangeLabel: '81–90',
    accent: '#EF4444',
    glow: 'rgba(239, 68, 68, 0.4)',
    mapUrl: mapEmberImg,
    mapFilter: 'hue-rotate(-22deg) saturate(1.38) contrast(1.08)',
    unlockLevel: 82,
    unlockPrevBossId: 80,
    bossIds: [81, 82, 83, 84, 85, 86, 87, 88, 89, 90]
  },
  {
    id: 10,
    name: 'Yulduzlar Taxti',
    subtitle: 'Koinot cho‘qqisi va 100-boss afsonaviy sinovi',
    rangeLabel: '91–100',
    accent: '#FDE047',
    glow: 'rgba(253, 224, 71, 0.42)',
    mapUrl: mapEternityGateImg,
    mapFilter: 'hue-rotate(-140deg) saturate(1.25) contrast(1.08)',
    unlockLevel: 92,
    unlockPrevBossId: 90,
    bossIds: [91, 92, 93, 94, 95, 96, 97, 98, 99, 100]
  }
];

export interface Boss {
  id: number;
  name: string;
  title: string;
  realmId: RealmId;
  stage: number; // 1..10 inside realm
  isRealmBoss?: boolean;
  hp: number;
  xp: number;
  unlockLevel: number;
  difficulty: Difficulty;
  lore: string;
  timeLimit: number;
  reward: number;
  artKey: BossArtKey;
  mapX: number; // percentage 0..100
  mapY: number; // percentage 0..100
}

// 10 well-spaced winding map positions per realm (safe from title stamp & zero overlap even at 360px width)
const MAP_COORDS: [number, number][] = [
  [11, 78],
  [20, 44],
  [30, 76],
  [41, 36],
  [50, 68],
  [60, 32],
  [69, 76],
  [79, 44],
  [89, 74],
  [88, 28]
];

export const BOSSES: Boss[] = [
  // ─── REALM 1: KUL VODIYSI (1–10) ───────────────────────────────────────────
  {
    id: 1, realmId: 1, stage: 1, name: 'KUL SOYASI', title: 'Darvoza Qo‘riqchisi',
    hp: 10, xp: 120, unlockLevel: 1, difficulty: 'Oson',
    lore: 'Vodiyning kirishida turgan ilk soya. Tez boshlab ritmni ushla!',
    timeLimit: 90, reward: 2, artKey: 'shadow', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 13, realmId: 1, stage: 2, name: 'ZANJIRLI LICH', title: 'Yashil Olov Ritsari',
    hp: 13, xp: 150, unlockLevel: 2, difficulty: 'Oson',
    lore: 'Qadimiy zindondan tirilgan suyak jangchi. Har bir zarba uning zanjirini uzadi.',
    timeLimit: 88, reward: 3, artKey: 'bone', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 2, realmId: 1, stage: 3, name: 'MAGMA SHIR', title: 'Vulqon Yirtqichi',
    hp: 16, xp: 180, unlockLevel: 2, difficulty: 'Oson',
    lore: 'Tosh yolidan lava tomchilayotgan yirtqich. To‘xtamasdan bosim ber!',
    timeLimit: 85, reward: 3, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 14, realmId: 1, stage: 4, name: 'QONLI GLADIATOR', title: 'Arena Chempioni',
    hp: 19, xp: 210, unlockLevel: 3, difficulty: 'Oson',
    lore: 'Shoxli dubulg‘a ortida shafqatsiz tajriba yashiringan. Kombo qil!',
    timeLimit: 82, reward: 4, artKey: 'warlord', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 3, realmId: 1, stage: 5, name: 'TEMIR KOLOSS', title: 'Po‘lat Qo‘rg‘on',
    hp: 24, xp: 270, unlockLevel: 4, difficulty: "O'rta",
    lore: 'Og‘ir zirhli ulkan dev. Kritik zarbalar uning qalqonini parchalaydi.',
    timeLimit: 80, reward: 5, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 15, realmId: 1, stage: 6, name: 'CHAQMOQ REYPER', title: 'Bo‘ron Jallodi',
    hp: 27, xp: 310, unlockLevel: 5, difficulty: "O'rta",
    lore: 'Chaqmoq tezligida uradi. Nafasni buzmasdan tempni ko‘tar!',
    timeLimit: 78, reward: 6, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 16, realmId: 1, stage: 7, name: 'QUTB SOHIBI', title: 'Muz Elchisi',
    hp: 30, xp: 350, unlockLevel: 5, difficulty: "O'rta",
    lore: 'Olov vodiysiga muzlikdan kelgan sovuq sinov.',
    timeLimit: 76, reward: 6, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 4, realmId: 1, stage: 8, name: 'INFERNO AJDAR', title: 'Olov Qanoti',
    hp: 34, xp: 410, unlockLevel: 6, difficulty: "O'rta",
    lore: 'Nafasi temirni eritadi. G‘azab bosqichida ehtiyot bo‘l!',
    timeLimit: 74, reward: 7, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 17, realmId: 1, stage: 9, name: 'KOSMIK SOQCHI', title: 'Yulduz Darvozaboni',
    hp: 38, xp: 470, unlockLevel: 7, difficulty: "O'rta",
    lore: 'Qal’a ostonasidagi sirli soqchi. Uni yengib boshliqqa yo‘l och!',
    timeLimit: 72, reward: 8, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 18, realmId: 1, stage: 10, isRealmBoss: true, name: 'VULQON TITANI', title: 'Kul Vodiysi Hukmdori',
    hp: 44, xp: 600, unlockLevel: 8, difficulty: 'Qiyin',
    lore: '1-XARITA BOSSI! Uni yeng — bepul sanduq va Muzlik Qal’asiga darvoza ochiladi.',
    timeLimit: 75, reward: 15, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 2: MUZLIK QAL'ASI (11–20) ───────────────────────────────────────
  {
    id: 19, realmId: 2, stage: 1, name: 'QOR ARVOHI', title: 'Muz Qo‘riqchisi',
    hp: 46, xp: 650, unlockLevel: 9, difficulty: "O'rta",
    lore: 'Bo‘ron ichida ko‘rinmay qoladi. Har bir repni qat’iy bajar.',
    timeLimit: 72, reward: 8, artKey: 'frost', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 5, realmId: 2, stage: 2, name: 'MANGULIK RITSARI', title: 'Qabriston Sardori',
    hp: 49, xp: 700, unlockLevel: 10, difficulty: "O'rta",
    lore: 'Sovuq qilichi po‘latdan qattiq. Komboni uzmaslik — kalit.',
    timeLimit: 70, reward: 9, artKey: 'bone', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 20, realmId: 2, stage: 3, name: 'OBSIDIAN BO‘RI', title: 'Qoya Yirtqichi',
    hp: 52, xp: 760, unlockLevel: 11, difficulty: 'Qiyin',
    lore: 'Tezkor sakrashlari bilan tinim bermaydi. Tempni tushirma!',
    timeLimit: 68, reward: 10, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 21, realmId: 2, stage: 4, name: 'QO‘RG‘ON SARKARDASI', title: 'Shimol Generali',
    hp: 55, xp: 820, unlockLevel: 11, difficulty: 'Qiyin',
    lore: 'Muzlik armiyasining bosh qo‘mondoni. Qattiq jang kutyapti.',
    timeLimit: 68, reward: 11, artKey: 'warlord', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 6, realmId: 2, stage: 5, name: 'QUTB KOLOSSI', title: 'Muzlik Tog‘i',
    hp: 58, xp: 900, unlockLevel: 12, difficulty: 'Qiyin',
    lore: 'Har bir qadami qoyalarni larzaga soladi.',
    timeLimit: 66, reward: 12, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 22, realmId: 2, stage: 6, name: 'ZULMAT QO‘RIQCHISI', title: 'Qora Soya',
    hp: 62, xp: 980, unlockLevel: 13, difficulty: 'Qiyin',
    lore: 'Aurora ostida yashiringan sirli qotil.',
    timeLimit: 65, reward: 13, artKey: 'frost', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 23, realmId: 2, stage: 7, name: 'MOMAQALDIROQ ONI', title: 'Samoviy Jallod',
    hp: 65, xp: 1080, unlockLevel: 14, difficulty: 'Qiyin',
    lore: 'Yashin bilan qurollangan shafqatsiz jangchi.',
    timeLimit: 64, reward: 14, artKey: 'storm', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 7, realmId: 2, stage: 8, name: 'MUZ AJDARHOSI', title: 'Qorlar Hojasi',
    hp: 68, xp: 1200, unlockLevel: 14, difficulty: 'Qiyin',
    lore: 'Buzilgan qanotlari ham butun qal’ani larzaga keltiradi.',
    timeLimit: 62, reward: 15, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 24, realmId: 2, stage: 9, name: 'ABADIY KUZATUVCHI', title: 'Vaqt Soyasi',
    hp: 72, xp: 1350, unlockLevel: 15, difficulty: 'Ekstremal',
    lore: 'Yulduzlar nuri bilan himoyalangan so‘nggi soqchi.',
    timeLimit: 60, reward: 16, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 25, realmId: 2, stage: 10, isRealmBoss: true, name: 'MUZ IMPERATORI', title: 'Muzlik Qal’asi Hukmdori',
    hp: 78, xp: 1700, unlockLevel: 16, difficulty: 'Ekstremal',
    lore: '2-XARITA BOSSI! Uni yeng — bepul sanduq va Chaqmoq Taxtiga yo‘l ochiladi!',
    timeLimit: 65, reward: 28, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 3: CHAQMOQ TAXTI (21–30) ────────────────────────────────────────
  {
    id: 8, realmId: 3, stage: 1, name: 'YASHIN JALLODI', title: 'Osmon Qorovuli',
    hp: 80, xp: 1850, unlockLevel: 17, difficulty: 'Ekstremal',
    lore: 'Osmondagi qal’aning ilk himoyachisi. Tez va kuchli!',
    timeLimit: 62, reward: 15, artKey: 'storm', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 26, realmId: 3, stage: 2, name: 'ZULMAT SHAHZODASI', title: 'Tungi Merosxo‘r',
    hp: 84, xp: 2000, unlockLevel: 18, difficulty: 'Ekstremal',
    lore: 'Soya ichidan chiqib komboni sindirishga urinadi.',
    timeLimit: 60, reward: 16, artKey: 'bone', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 9, realmId: 3, stage: 3, name: 'ECLIPSE SHIR', title: 'Quyosh Yutuvchi',
    hp: 88, xp: 2200, unlockLevel: 19, difficulty: 'Ekstremal',
    lore: 'Chaqmoq bilan yonayotgan afsonaviy yirtqich.',
    timeLimit: 58, reward: 18, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 27, realmId: 3, stage: 4, name: 'VAQT YIRUVCHISI', title: 'Abadiy Suyak',
    hp: 90, xp: 2400, unlockLevel: 20, difficulty: 'Ekstremal',
    lore: 'Soniya va kuchni o‘z foydasiga aylantiradi.',
    timeLimit: 56, reward: 20, artKey: 'bone', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 28, realmId: 3, stage: 5, name: 'SAMO GLADIATORI', title: 'Yulduz Sarkardasi',
    hp: 94, xp: 2650, unlockLevel: 21, difficulty: 'Ekstremal',
    lore: 'Minglab janglarda mag‘lub bo‘lmagan afsonaviy sarkarda.',
    timeLimit: 56, reward: 22, artKey: 'warlord', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 10, realmId: 3, stage: 6, name: 'QORA YULDUZ GOLEM', title: 'Og‘irlik Hukmdori',
    hp: 98, xp: 2950, unlockLevel: 22, difficulty: 'Afsona',
    lore: 'Qal’a devorlaridan yasalgan yengilmas koloss.',
    timeLimit: 55, reward: 24, artKey: 'golem', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 29, realmId: 3, stage: 7, name: 'APOKALIPSIS AJDARI', title: 'Qiyomat Qanoti',
    hp: 102, xp: 3300, unlockLevel: 23, difficulty: 'Afsona',
    lore: 'Olov va chaqmoqni birlashtirgan so‘nggi ajdarho.',
    timeLimit: 54, reward: 26, artKey: 'dragon', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 11, realmId: 3, stage: 8, name: 'MUZLIK QOTILI', title: 'Muzlash Qismati',
    hp: 108, xp: 3800, unlockLevel: 23, difficulty: 'Afsona',
    lore: 'Eng buyuk jangchilar ham undan oldin chekingan.',
    timeLimit: 52, reward: 28, artKey: 'frost', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 30, realmId: 3, stage: 9, name: 'OLIY TITAN', title: 'Chaqmoq Cho‘qqisi',
    hp: 114, xp: 4400, unlockLevel: 24, difficulty: 'Afsona',
    lore: 'Koinot Hukmdori oldidagi so‘nggi bahaybat sinov.',
    timeLimit: 52, reward: 32, artKey: 'titan', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 12, realmId: 3, stage: 10, isRealmBoss: true, name: 'KOINOT HUKMDORI', title: 'Chaqmoq Taxti Bossi',
    hp: 125, xp: 6000, unlockLevel: 25, difficulty: 'Afsona',
    lore: '3-XARITA BOSSI! Uni yeng — bepul sanduq va Qonli Cho‘l darvozasi ochiladi!',
    timeLimit: 55, reward: 48, artKey: 'void', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 4: QONLI CHO'L (31–40) ─────────────────────────────────────────
  {
    id: 31, realmId: 4, stage: 1, name: 'QUM QOTILI', title: 'Bo‘ron Soyasi',
    hp: 130, xp: 6500, unlockLevel: 26, difficulty: 'Ekstremal',
    lore: 'Qizil qum bo‘ronidan to‘satdan zarba beruvchi jangchi.',
    timeLimit: 60, reward: 24, artKey: 'warlord', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 32, realmId: 4, stage: 2, name: 'MIS GLADIATORI', title: 'Cho‘l Qamoqxonachisi',
    hp: 136, xp: 7000, unlockLevel: 27, difficulty: 'Ekstremal',
    lore: 'Yuzlab janglardan o‘tgan qattiq temir sarkarda.',
    timeLimit: 58, reward: 26, artKey: 'warlord', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 33, realmId: 4, stage: 3, name: 'BARXAN YIRTQICHI', title: 'Olovli Arslon',
    hp: 142, xp: 7600, unlockLevel: 28, difficulty: 'Ekstremal',
    lore: 'Qizib turgan qumlarda yashovchi afsonaviy mahluq.',
    timeLimit: 58, reward: 28, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 34, realmId: 4, stage: 4, name: 'OBELISK RITSARI', title: 'La’natlangan Suyak',
    hp: 148, xp: 8200, unlockLevel: 29, difficulty: 'Afsona',
    lore: 'Qora obelisklar kuchidan qayta tirilgan qadimiy ruh.',
    timeLimit: 56, reward: 30, artKey: 'bone', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 35, realmId: 4, stage: 5, name: 'QUYOSH GOLEMI', title: 'Olovli Qoya',
    hp: 155, xp: 9000, unlockLevel: 30, difficulty: 'Afsona',
    lore: 'Cho‘l issig‘ida toblangan bahaybat tosh dev.',
    timeLimit: 56, reward: 32, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 36, realmId: 4, stage: 6, name: 'BO‘RON SULTONI', title: 'Yashin Qo‘mondoni',
    hp: 162, xp: 9800, unlockLevel: 31, difficulty: 'Afsona',
    lore: 'Qum va chaqmoqni aralashtirib hujum qiladi.',
    timeLimit: 55, reward: 35, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 37, realmId: 4, stage: 7, name: 'TUNGI MUZ SHOHI', title: 'Sovuq Sarob',
    hp: 168, xp: 10800, unlockLevel: 32, difficulty: 'Afsona',
    lore: 'Jazirama cho‘l kechasida paydo bo‘luvchi muz hukmdori.',
    timeLimit: 55, reward: 38, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 38, realmId: 4, stage: 8, name: 'SAHRO AJDARHOSI', title: 'Qonli Qanot',
    hp: 175, xp: 12000, unlockLevel: 33, difficulty: 'Afsona',
    lore: 'Osmondagi qizil bulutlarni yirtib uchuvchi ajdarho.',
    timeLimit: 54, reward: 40, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 39, realmId: 4, stage: 9, name: 'SOYA IMPERATORI', title: 'Obelisk Qo‘riqchisi',
    hp: 182, xp: 13500, unlockLevel: 34, difficulty: 'Afsona',
    lore: 'Qonli Cho‘l boshlig‘idan oldingi so‘nggi to‘siq.',
    timeLimit: 54, reward: 44, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 40, realmId: 4, stage: 10, isRealmBoss: true, name: 'QONLI TITAN', title: "Qonli Cho'l Hukmdori",
    hp: 195, xp: 16000, unlockLevel: 35, difficulty: 'Afsona',
    lore: '4-XARITA BOSSI! Uni yeng — bepul sanduq va Abadiyat Darvozasi ochiladi!',
    timeLimit: 58, reward: 65, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 5: ABADIYAT DARVOZASI (41–50) ───────────────────────────────────
  {
    id: 41, realmId: 5, stage: 1, name: 'ASTRAL QOROVUL', title: 'Yulduz Darvozasi',
    hp: 200, xp: 17500, unlockLevel: 36, difficulty: 'Afsona',
    lore: 'Portal ostonasida turgan yorug‘ va sovuq himoyachi.',
    timeLimit: 60, reward: 34, artKey: 'frost', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 42, realmId: 5, stage: 2, name: 'NEBULA SOYASI', title: 'Tuman Qotili',
    hp: 210, xp: 19000, unlockLevel: 37, difficulty: 'Afsona',
    lore: 'Koinot changlari orasidan ko‘rinmay hujum qiladi.',
    timeLimit: 58, reward: 36, artKey: 'void', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 43, realmId: 5, stage: 3, name: 'GALAKTIKA LICH', title: 'Vaqt Ustasi',
    hp: 220, xp: 21000, unlockLevel: 38, difficulty: 'Afsona',
    lore: 'Abadiy suyak va yashil yulduz energiyasidan yaralgan.',
    timeLimit: 58, reward: 38, artKey: 'bone', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 44, realmId: 5, stage: 4, name: 'YULDUZ ARSLONI', title: 'Koinot Yirtqichi',
    hp: 230, xp: 23000, unlockLevel: 39, difficulty: 'Afsona',
    lore: 'Yorug‘lik tezligida uruvchi afsonaviy mahluq.',
    timeLimit: 56, reward: 40, artKey: 'beast', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 45, realmId: 5, stage: 5, name: 'OLIY SARKARDA', title: 'Samoviy Gladiator',
    hp: 240, xp: 25500, unlockLevel: 40, difficulty: 'Afsona',
    lore: 'Yulduzlar oralig‘idagi minglab arenalar g‘olibi.',
    timeLimit: 56, reward: 44, artKey: 'warlord', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 46, realmId: 5, stage: 6, name: 'KVANT KOLOSSI', title: 'Og‘irlik Dev',
    hp: 250, xp: 28000, unlockLevel: 41, difficulty: 'Afsona',
    lore: 'Qora tuynuk kuchi bilan to‘ldirilgan zirhli dev.',
    timeLimit: 56, reward: 46, artKey: 'golem', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 47, realmId: 5, stage: 7, name: 'CHAQMOQ SARKARDASI', title: 'Momaqaldiroq Hukmdori',
    hp: 262, xp: 31000, unlockLevel: 42, difficulty: 'Afsona',
    lore: 'Har bir chaqmoq zarbasi qal’ani titratadi.',
    timeLimit: 55, reward: 50, artKey: 'storm', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 48, realmId: 5, stage: 8, name: 'OLOVLI FENIKS AJDAR', title: 'Abadiyat Qanoti',
    hp: 275, xp: 35000, unlockLevel: 43, difficulty: 'Afsona',
    lore: 'O‘chmas yulduz olovida yonuvchi ulkan ajdarho.',
    timeLimit: 55, reward: 54, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 49, realmId: 5, stage: 9, name: 'SAMO TITANI', title: 'So‘nggi Qo‘riqchi',
    hp: 288, xp: 40000, unlockLevel: 44, difficulty: 'Afsona',
    lore: 'Abadiyat Hukmdoridan oldingi eng qudratli dev.',
    timeLimit: 58, reward: 60, artKey: 'titan', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 50, realmId: 5, stage: 10, isRealmBoss: true, name: 'ABADIYAT HUKMDORI', title: 'Abadiyat Darvozasi Bossi',
    hp: 300, xp: 50000, unlockLevel: 45, difficulty: 'Afsona',
    lore: '5-XARITA BOSSI! Uni yeng — bepul sanduq va Zulmat Zindoni ochiladi!',
    timeLimit: 65, reward: 88, artKey: 'void', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 6: ZULMAT ZINDONI (51–60) ───────────────────────────────────────
  {
    id: 51, realmId: 6, stage: 1, name: 'ZULMAT SOQCHISI', title: 'Qora Zindon Qo‘riqchisi',
    hp: 310, xp: 52000, unlockLevel: 46, difficulty: 'Ekstremal',
    lore: 'Binafsha tuman ichidan chiqqan birinchi zindon posboni.',
    timeLimit: 66, reward: 42, artKey: 'bone', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 52, realmId: 6, stage: 2, name: 'SOYA SARKARDASI', title: 'Suyak Legioneri',
    hp: 320, xp: 54000, unlockLevel: 47, difficulty: 'Ekstremal',
    lore: 'Qorong‘u zanjirlarda yashagan sodiq ritsar.',
    timeLimit: 66, reward: 44, artKey: 'bone', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 53, realmId: 6, stage: 3, name: 'TUNGI YIRTQICH', title: 'Zindon Maxluqi',
    hp: 332, xp: 56000, unlockLevel: 48, difficulty: 'Ekstremal',
    lore: 'Har bir nafasini soya kuchidan oladigan yirtqich.',
    timeLimit: 65, reward: 46, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 54, realmId: 6, stage: 4, name: 'BINAFSHA GLADIATOR', title: 'Qonli Qal’a Jallodi',
    hp: 344, xp: 58000, unlockLevel: 49, difficulty: 'Afsona',
    lore: 'Og‘ir bolta zarbasi bilan zaminni titratadi.',
    timeLimit: 65, reward: 48, artKey: 'warlord', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 55, realmId: 6, stage: 5, name: 'OBSIDIAN KOLOSS', title: 'Qora Dev',
    hp: 356, xp: 61000, unlockLevel: 50, difficulty: 'Afsona',
    lore: 'Tosh va soya sehridan yasalgan mustahkam dev.',
    timeLimit: 64, reward: 52, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 56, realmId: 6, stage: 6, name: 'SOYA REYPER', title: 'Tuman Chaqmog‘i',
    hp: 368, xp: 64000, unlockLevel: 51, difficulty: 'Afsona',
    lore: 'Qorong‘ulikda chaqmoq kabi tezkor hujum qiladi.',
    timeLimit: 64, reward: 55, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 57, realmId: 6, stage: 7, name: 'MUZLAGAN RUH', title: 'Sovuq Zulmat',
    hp: 380, xp: 67000, unlockLevel: 52, difficulty: 'Afsona',
    lore: 'Zindonning tubidan chiqqan abadiy sovuq.',
    timeLimit: 63, reward: 58, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 58, realmId: 6, stage: 8, name: 'ZULMAT AJDARHOSI', title: 'Qora Qanot',
    hp: 392, xp: 71000, unlockLevel: 54, difficulty: 'Afsona',
    lore: 'Yorug‘likni yutadigan afsonaviy qora ajdar.',
    timeLimit: 63, reward: 62, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 59, realmId: 6, stage: 9, name: 'ABIS QO‘RIQCHISI', title: 'Bo‘shliq Darvozasi',
    hp: 405, xp: 75000, unlockLevel: 56, difficulty: 'Afsona',
    lore: 'Zindon hukmdoridan oldingi so‘nggi to‘siq.',
    timeLimit: 64, reward: 68, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 60, realmId: 6, stage: 10, isRealmBoss: true, name: 'ZULMAT IMPERATORI', title: 'Zulmat Zindoni Bossi',
    hp: 420, xp: 82000, unlockLevel: 58, difficulty: 'Afsona',
    lore: '6-XARITA BOSSI! Uni yeng — bepul sanduq va Oltin Saroy ochiladi!',
    timeLimit: 68, reward: 100, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 7: OLTIN SAROY (61–70) ──────────────────────────────────────────
  {
    id: 61, realmId: 7, stage: 1, name: 'OLTIN QOROVUL', title: 'Saroy Posboni',
    hp: 430, xp: 85000, unlockLevel: 59, difficulty: 'Afsona',
    lore: 'Oltin darvozalarni qo‘riqlaydigan qat’iy jangchi.',
    timeLimit: 68, reward: 50, artKey: 'warlord', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 62, realmId: 7, stage: 2, name: 'QUYOSH SOYASI', title: 'Nurli Qotil',
    hp: 442, xp: 88000, unlockLevel: 60, difficulty: 'Afsona',
    lore: 'Quyosh nuri ostida ko‘zdan g‘oyib bo‘ladi.',
    timeLimit: 67, reward: 52, artKey: 'dragon', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 63, realmId: 7, stage: 3, name: 'BRONZA ARSLON', title: 'Saroy Yirtqichi',
    hp: 454, xp: 92000, unlockLevel: 61, difficulty: 'Afsona',
    lore: 'Qadimiy oltindan yasalgan tirik qo‘riqchi.',
    timeLimit: 67, reward: 55, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 64, realmId: 7, stage: 4, name: 'TOJLI LICH', title: 'Qadimiy Shoh',
    hp: 466, xp: 96000, unlockLevel: 62, difficulty: 'Afsona',
    lore: 'Oltin saroyning ilk hukmdori ruhi.',
    timeLimit: 66, reward: 58, artKey: 'bone', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 65, realmId: 7, stage: 5, name: 'QIROL GOLEMI', title: 'Oltin Qalqon',
    hp: 480, xp: 100000, unlockLevel: 63, difficulty: 'Afsona',
    lore: 'Deyarli sindirib bo‘lmaydigan og‘ir oltin zirh.',
    timeLimit: 66, reward: 62, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 66, realmId: 7, stage: 6, name: 'NUR CHAQMOG‘I', title: 'Quyosh Jallodi',
    hp: 494, xp: 105000, unlockLevel: 64, difficulty: 'Afsona',
    lore: 'Yorqin zarbalari bilan ritmni sinaydi.',
    timeLimit: 65, reward: 65, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 67, realmId: 7, stage: 7, name: 'MUZ SARKARDASI', title: 'Sovuq Olmaz',
    hp: 508, xp: 110000, unlockLevel: 66, difficulty: 'Afsona',
    lore: 'Saroy xazinasini qo‘riqlayotgan sovuq ustoz.',
    timeLimit: 65, reward: 68, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 68, realmId: 7, stage: 8, name: 'QUYOSH AJDARI', title: 'Oltin Qanot',
    hp: 522, xp: 116000, unlockLevel: 67, difficulty: 'Afsona',
    lore: 'Osmonni oltin olov bilan yoritadigan ajdarho.',
    timeLimit: 64, reward: 72, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 69, realmId: 7, stage: 9, name: 'ASTRAL XAZINACHI', title: 'Qirollik Soqchisi',
    hp: 538, xp: 122000, unlockLevel: 69, difficulty: 'Afsona',
    lore: 'Oltin Titan taxti oldidagi so‘nggi to‘siq.',
    timeLimit: 65, reward: 78, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 70, realmId: 7, stage: 10, isRealmBoss: true, name: 'OLTIN TITAN', title: 'Oltin Saroy Hukmdori',
    hp: 555, xp: 132000, unlockLevel: 70, difficulty: 'Afsona',
    lore: '7-XARITA BOSSI! Uni yeng — bepul sanduq va Zumrad O‘rmon ochiladi!',
    timeLimit: 70, reward: 120, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 8: ZUMRAD O'RMON (71–80) ────────────────────────────────────────
  {
    id: 71, realmId: 8, stage: 1, name: 'ZUMRAD SOYASI', title: 'Yashil Ovchi',
    hp: 565, xp: 138000, unlockLevel: 71, difficulty: 'Afsona',
    lore: 'Daraxtlar soyasidan chaqmoqdek chiqib keladi.',
    timeLimit: 70, reward: 58, artKey: 'beast', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 72, realmId: 8, stage: 2, name: 'O‘RMON BO‘RISI', title: 'Yashil Yirtqich',
    hp: 580, xp: 144000, unlockLevel: 72, difficulty: 'Afsona',
    lore: 'To‘xtamasdan hujum qiluvchi qadimiy o‘rmon bo‘risi.',
    timeLimit: 69, reward: 60, artKey: 'beast', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 73, realmId: 8, stage: 3, name: 'SHOXLI RITSAR', title: 'Barg Zirhi',
    hp: 595, xp: 150000, unlockLevel: 73, difficulty: 'Afsona',
    lore: 'Tabiat qudrati bilan himoyalangan sodiq ritsar.',
    timeLimit: 69, reward: 64, artKey: 'bone', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 74, realmId: 8, stage: 4, name: 'QADIMIY SARKARDA', title: 'O‘rmon Generali',
    hp: 610, xp: 156000, unlockLevel: 74, difficulty: 'Afsona',
    lore: 'Yuz yillik janglar tajribasiga ega himoyachi.',
    timeLimit: 68, reward: 68, artKey: 'warlord', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 75, realmId: 8, stage: 5, name: 'ZUMRAD KOLOSS', title: 'Ildiz Dev',
    hp: 625, xp: 164000, unlockLevel: 75, difficulty: 'Afsona',
    lore: 'Qoyalardan va ulkan ildizlardan yaralgan tog‘ dev.',
    timeLimit: 68, reward: 72, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 76, realmId: 8, stage: 6, name: 'BO‘RON DRUIDI', title: 'Yashil Yashin',
    hp: 640, xp: 172000, unlockLevel: 76, difficulty: 'Afsona',
    lore: 'Yomg‘ir va yashinni chaqiruvchi sirli jangchi.',
    timeLimit: 67, reward: 76, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 77, realmId: 8, stage: 7, name: 'QISHQI RUH', title: 'Muzlagan O‘rmon',
    hp: 655, xp: 180000, unlockLevel: 78, difficulty: 'Afsona',
    lore: 'Tuman orasidagi sovuq va keskin sinov.',
    timeLimit: 67, reward: 80, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 78, realmId: 8, stage: 8, name: 'YASHIL AJDARHO', title: 'O‘rmon Qanoti',
    hp: 672, xp: 190000, unlockLevel: 79, difficulty: 'Afsona',
    lore: 'Qadimiy o‘rmon tepasidan uchuvchi afsonaviy ajdar.',
    timeLimit: 66, reward: 85, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 79, realmId: 8, stage: 9, name: 'ABADIY SHAMAN', title: 'Ruhlar Qo‘riqchisi',
    hp: 690, xp: 200000, unlockLevel: 81, difficulty: 'Afsona',
    lore: 'Zumrad Titan oldidagi so‘nggi sirli darvozabon.',
    timeLimit: 68, reward: 92, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 80, realmId: 8, stage: 10, isRealmBoss: true, name: 'ZUMRAD TITAN', title: "Zumrad O'rmon Hukmdori",
    hp: 710, xp: 215000, unlockLevel: 82, difficulty: 'Afsona',
    lore: '8-XARITA BOSSI! Uni yeng — bepul sanduq va Vulkan Tubi ochiladi!',
    timeLimit: 72, reward: 145, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 9: VULKAN TUBI (81–90) ──────────────────────────────────────────
  {
    id: 81, realmId: 9, stage: 1, name: 'LAVA SOYASI', title: 'Chuqur Qorovul',
    hp: 725, xp: 225000, unlockLevel: 83, difficulty: 'Afsona',
    lore: 'Qaynoq magma ustida kutib turgan birinchi jangchi.',
    timeLimit: 72, reward: 68, artKey: 'golem', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 82, realmId: 9, stage: 2, name: 'KUL RITSARI', title: 'Olovli Suyak',
    hp: 742, xp: 235000, unlockLevel: 84, difficulty: 'Afsona',
    lore: 'Vulkan tubida ham so‘nmaydigan qadimiy jangchi.',
    timeLimit: 72, reward: 72, artKey: 'bone', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 83, realmId: 9, stage: 3, name: 'MAGMA MAXLUQ', title: 'Olovli Yirtqich',
    hp: 760, xp: 245000, unlockLevel: 85, difficulty: 'Afsona',
    lore: 'Qizil toshlardan yaralgan tezkor yirtqich.',
    timeLimit: 71, reward: 76, artKey: 'beast', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 84, realmId: 9, stage: 4, name: 'OLOV GLADIATORI', title: 'Krakatoa Chempioni',
    hp: 778, xp: 256000, unlockLevel: 86, difficulty: 'Afsona',
    lore: 'Qaynoq maydonda minglab janglarda g‘olib chiqqan.',
    timeLimit: 71, reward: 80, artKey: 'warlord', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 85, realmId: 9, stage: 5, name: 'VULQON KOLOSSI', title: 'Qaynoq Tog‘',
    hp: 796, xp: 268000, unlockLevel: 87, difficulty: 'Afsona',
    lore: 'Har bir zarbasi lava to‘lqinlarini qo‘zg‘atadi.',
    timeLimit: 70, reward: 84, artKey: 'golem', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 86, realmId: 9, stage: 6, name: 'OLOV BO‘RONI', title: 'Magma Jallodi',
    hp: 815, xp: 280000, unlockLevel: 88, difficulty: 'Afsona',
    lore: 'Kul va chaqmoqni aralashtirib hujum qiladi.',
    timeLimit: 70, reward: 88, artKey: 'storm', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 87, realmId: 9, stage: 7, name: 'QORA MUZ SOHIBI', title: 'Qarama-qarshi Kuch',
    hp: 834, xp: 292000, unlockLevel: 89, difficulty: 'Afsona',
    lore: 'Olov ichida muz qalqoni bilan jang qiladi.',
    timeLimit: 69, reward: 94, artKey: 'frost', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 88, realmId: 9, stage: 8, name: 'QADIMIY MAGMA AJDAR', title: 'Vulqon Qiroli',
    hp: 854, xp: 306000, unlockLevel: 90, difficulty: 'Afsona',
    lore: 'Qizil osmonni titratuvchi eng dahshatli ajdarho.',
    timeLimit: 70, reward: 100, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 89, realmId: 9, stage: 9, name: 'OLOVLI SOYA', title: 'Vulkan Darvozaboni',
    hp: 875, xp: 320000, unlockLevel: 91, difficulty: 'Afsona',
    lore: 'So‘nggi xarita oldidagi eng og‘ir qo‘riqchi.',
    timeLimit: 72, reward: 110, artKey: 'void', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 90, realmId: 9, stage: 10, isRealmBoss: true, name: 'INFERNO TITAN', title: 'Vulkan Tubi Hukmdori',
    hp: 900, xp: 340000, unlockLevel: 92, difficulty: 'Afsona',
    lore: '9-XARITA BOSSI! Uni yeng — bepul sanduq va Yulduzlar Taxti ochiladi!',
    timeLimit: 75, reward: 175, artKey: 'titan', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 10: YULDUZLAR TAXTI (91–100) ────────────────────────────────────
  {
    id: 91, realmId: 10, stage: 1, name: 'KOINOT POSBONI', title: 'Yulduz Darvozasi',
    hp: 915, xp: 355000, unlockLevel: 92, difficulty: 'Afsona',
    lore: 'Yakuniy xaritaga kirishning birinchi yorqin sinovi.',
    timeLimit: 75, reward: 80, artKey: 'frost', mapX: MAP_COORDS[0][0], mapY: MAP_COORDS[0][1]
  },
  {
    id: 92, realmId: 10, stage: 2, name: 'KVAZAR SOYASI', title: 'Yorug‘lik Qotili',
    hp: 930, xp: 370000, unlockLevel: 93, difficulty: 'Afsona',
    lore: 'Yulduzlar portlashidan tug‘ilgan chaqqon soya.',
    timeLimit: 75, reward: 85, artKey: 'storm', mapX: MAP_COORDS[1][0], mapY: MAP_COORDS[1][1]
  },
  {
    id: 93, realmId: 10, stage: 3, name: 'ABADIY RITSAR', title: 'Koinot Suyagi',
    hp: 945, xp: 385000, unlockLevel: 94, difficulty: 'Afsona',
    lore: 'Ming yillik yulduz jangchilarining eng kuchlisi.',
    timeLimit: 75, reward: 90, artKey: 'bone', mapX: MAP_COORDS[2][0], mapY: MAP_COORDS[2][1]
  },
  {
    id: 94, realmId: 10, stage: 4, name: 'GALAKTIKA ARSLONI', title: 'Supernova Yirtqichi',
    hp: 960, xp: 400000, unlockLevel: 95, difficulty: 'Afsona',
    lore: 'Chidamlilik va tezlikni so‘nggi chegarasigacha sinaydi.',
    timeLimit: 74, reward: 95, artKey: 'beast', mapX: MAP_COORDS[3][0], mapY: MAP_COORDS[3][1]
  },
  {
    id: 95, realmId: 10, stage: 5, name: 'SAMO IMPERATORI', title: 'Yulduzlar Generali',
    hp: 975, xp: 420000, unlockLevel: 96, difficulty: 'Afsona',
    lore: 'Butun koinot arenalarining mag‘lub bo‘lmagan sardori.',
    timeLimit: 74, reward: 102, artKey: 'warlord', mapX: MAP_COORDS[4][0], mapY: MAP_COORDS[4][1]
  },
  {
    id: 96, realmId: 10, stage: 6, name: 'NEYTRON KOLOSSI', title: 'Gravitatsiya Dev',
    hp: 990, xp: 440000, unlockLevel: 96, difficulty: 'Afsona',
    lore: 'Cheksiz og‘irlik bilan to‘ldirilgan so‘nggi qalqon.',
    timeLimit: 75, reward: 110, artKey: 'golem', mapX: MAP_COORDS[5][0], mapY: MAP_COORDS[5][1]
  },
  {
    id: 97, realmId: 10, stage: 7, name: 'PULSAR HUKMDORI', title: 'Koinot Chaqmog‘i',
    hp: 1010, xp: 465000, unlockLevel: 97, difficulty: 'Afsona',
    lore: 'Har soniyada yorug‘lik to‘lqinlarini tarqatadi.',
    timeLimit: 75, reward: 118, artKey: 'storm', mapX: MAP_COORDS[6][0], mapY: MAP_COORDS[6][1]
  },
  {
    id: 98, realmId: 10, stage: 8, name: 'ASTRA AJDARHO', title: 'Yulduzlar Qanoti',
    hp: 1030, xp: 495000, unlockLevel: 98, difficulty: 'Afsona',
    lore: 'Oliy Imperatorning so‘nggi qo‘riqchi ajdarhosi.',
    timeLimit: 76, reward: 128, artKey: 'dragon', mapX: MAP_COORDS[7][0], mapY: MAP_COORDS[7][1]
  },
  {
    id: 99, realmId: 10, stage: 9, name: 'MUTLAQ TITAN', title: '100-Sinov Ostonasi',
    hp: 1050, xp: 530000, unlockLevel: 99, difficulty: 'Afsona',
    lore: 'Oliy Afsona darajasidan oldingi eng buyuk jang.',
    timeLimit: 78, reward: 140, artKey: 'titan', mapX: MAP_COORDS[8][0], mapY: MAP_COORDS[8][1]
  },
  {
    id: 100, realmId: 10, stage: 10, isRealmBoss: true, name: 'OLIY IMPERATOR', title: 'Pushup Legends · 100-Boss',
    hp: 1080, xp: 650000, unlockLevel: 100, difficulty: 'Afsona',
    lore: '10 xarita va 100 bossning eng oliy cho‘qqisi! Yeng — bepul sanduq va mutlaq afsona maqomi!',
    timeLimit: 85, reward: 260, artKey: 'void', mapX: MAP_COORDS[9][0], mapY: MAP_COORDS[9][1]
  }
];

export function getBoss(id: number): Boss | undefined {
  return BOSSES.find((b) => b.id === id);
}

export function getRealm(id: RealmId): ArenaRealm {
  return REALMS.find((r) => r.id === id) ?? REALMS[0];
}

export function getBossesInRealm(realmId: RealmId): Boss[] {
  return BOSSES.filter((b) => b.realmId === realmId).sort((a, b) => a.stage - b.stage);
}

export function getRealmFinalBossId(realmId: RealmId): number {
  const realmBosses = getBossesInRealm(realmId);
  const final = realmBosses.find((b) => b.isRealmBoss) ?? realmBosses[realmBosses.length - 1];
  return final ? final.id : realmId * 10;
}

export function isRealmUnlocked(realm: ArenaRealm, level: number, completed: number[]): boolean {
  if (realm.id === 1) return true;
  if (level >= realm.unlockLevel) return true;
  if (realm.unlockPrevBossId && completed.includes(realm.unlockPrevBossId)) return true;
  const neededCount = (realm.id - 1) * 10;
  return completed.length >= neededCount;
}

export function isBossUnlocked(boss: Boss, level: number, completed: number[] = []): boolean {
  const realm = getRealm(boss.realmId);
  if (!isRealmUnlocked(realm, level, completed)) return false;
  if (boss.stage === 1) return true;
  if (completed.includes(boss.id)) return true;
  if (level >= boss.unlockLevel) return true;
  const prev = BOSSES.find((b) => b.realmId === boss.realmId && b.stage === boss.stage - 1);
  return prev ? completed.includes(prev.id) : false;
}

export function bossesByDifficulty(diff: Difficulty): Boss[] {
  return BOSSES.filter((b) => b.difficulty === diff);
}

export function getBossArtworkUrl(artKey: BossArtKey): string {
  switch (artKey) {
    case 'bone':
      return bossBoneImg;
    case 'beast':
      return bossBeastImg;
    case 'warlord':
      return bossWarlordImg;
    case 'golem':
      return bossGolemImg;
    case 'storm':
      return bossStormImg;
    case 'frost':
      return bossFrostImg;
    case 'dragon':
      return bossDragonImg;
    case 'void':
      return bossVoidImg;
    case 'titan':
      return bossTitanImg;
    case 'shadow':
      return bossShadowImg;
    default:
      return bossBoneImg;
  }
}

export const HERO_BACKDROP_URL = heroBackdropImg;
export const AUTH_KEY_ART_URL = authKeyArtImg;

/** Pure helper for daily reward curve (tightened YADRO economy for 365-day progression) */
export function getDailyRewardForDay(day: number): { amount: number; isMilestone: boolean; milestoneName: string | null } {
  const d = Math.max(1, Math.min(365, Math.floor(day)));
  const milestones: Record<number, { amount: number; name: string }> = {
    7: { amount: 25, name: 'Birinchi Hafta' },
    14: { amount: 45, name: 'Ikki Haftalik Intizom' },
    30: { amount: 100, name: 'Temir Oy' },
    60: { amount: 180, name: 'Ikki Oylik Iroda' },
    100: { amount: 300, name: 'Yuz Kunlik Jangchi' },
    180: { amount: 500, name: 'Yarim Yil Afsonasi' },
    365: { amount: 1500, name: 'Mutlaq Chempion' }
  };
  if (milestones[d]) {
    return { amount: milestones[d].amount, isMilestone: true, milestoneName: milestones[d].name };
  }
  const base = 2 + Math.floor((d - 1) / 45);
  const wave = d % 5 === 0 ? 3 : d % 3 === 0 ? 1 : 0;
  return { amount: Math.min(12, base + wave), isMilestone: false, milestoneName: null };
}

export function getBattlePassXpForLevel(level: number): number {
  return Math.max(100, level * 100);
}
