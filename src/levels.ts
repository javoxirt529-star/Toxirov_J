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
export const WELCOME_BONUS_YADRO = 100;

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
  { minLevel: 100, title: 'Pushup God', tier: 'S++', accent: '#22C55E' }
];

export function getRank(level: number): Rank {
  let chosen: RankDef = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) chosen = r;
  }
  return { title: chosen.title, tier: chosen.tier, accent: chosen.accent };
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

export type RealmId = 1 | 2 | 3 | 4 | 5;

export interface ArenaRealm {
  id: RealmId;
  name: string;
  subtitle: string;
  rangeLabel: string;
  accent: string;
  glow: string;
  mapUrl: string;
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
    unlockLevel: 10,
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
    unlockLevel: 25,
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
    unlockLevel: 50,
    unlockPrevBossId: 12,
    bossIds: [31, 32, 33, 34, 35, 36, 37, 38, 39, 40]
  },
  {
    id: 5,
    name: 'Abadiyat Darvozasi',
    subtitle: 'Yulduzlar portali va mutlaq afsona sinovi',
    rangeLabel: '41–50',
    accent: '#34D399',
    glow: 'rgba(52, 211, 153, 0.38)',
    mapUrl: mapEternityGateImg,
    unlockLevel: 75,
    unlockPrevBossId: 40,
    bossIds: [41, 42, 43, 44, 45, 46, 47, 48, 49, 50]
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

// 10 winding map positions per realm so the path feels like a real campaign journey
const MAP_COORDS: [number, number][] = [
  [10, 74],
  [21, 56],
  [33, 72],
  [44, 48],
  [53, 66],
  [64, 40],
  [73, 60],
  [80, 32],
  [89, 50],
  [90, 22]
];

export const BOSSES: Boss[] = [
  // ─── REALM 1: KUL VODIYSI (1–10) ───────────────────────────────────────────
  {
    id: 1,
    realmId: 1,
    stage: 1,
    name: 'KUL SOYASI',
    title: 'Darvoza Qo‘riqchisi',
    hp: 10,
    xp: 120,
    unlockLevel: 1,
    difficulty: 'Oson',
    lore: 'Vodiyning kirishida turgan ilk soya. Tez boshlab ritmni ushla!',
    timeLimit: 90,
    reward: 10,
    artKey: 'shadow',
    mapX: MAP_COORDS[0][0],
    mapY: MAP_COORDS[0][1]
  },
  {
    id: 13,
    realmId: 1,
    stage: 2,
    name: 'ZANJIRLI LICH',
    title: 'Yashil Olov Ritsari',
    hp: 13,
    xp: 150,
    unlockLevel: 2,
    difficulty: 'Oson',
    lore: 'Qadimiy zindondan tirilgan suyak jangchi. Har bir zarba uning zanjirini uzadi.',
    timeLimit: 88,
    reward: 12,
    artKey: 'bone',
    mapX: MAP_COORDS[1][0],
    mapY: MAP_COORDS[1][1]
  },
  {
    id: 2,
    realmId: 1,
    stage: 3,
    name: 'MAGMA SHIR',
    title: 'Vulqon Yirtqichi',
    hp: 16,
    xp: 180,
    unlockLevel: 3,
    difficulty: 'Oson',
    lore: 'Tosh yolidan lava tomchilayotgan yirtqich. To‘xtamasdan bosim ber!',
    timeLimit: 85,
    reward: 14,
    artKey: 'beast',
    mapX: MAP_COORDS[2][0],
    mapY: MAP_COORDS[2][1]
  },
  {
    id: 14,
    realmId: 1,
    stage: 4,
    name: 'QONLI GLADIATOR',
    title: 'Arena Chempioni',
    hp: 19,
    xp: 210,
    unlockLevel: 4,
    difficulty: 'Oson',
    lore: 'Shoxli dubulg‘a ortida shafqatsiz tajriba yashiringan. Kombo qil!',
    timeLimit: 82,
    reward: 16,
    artKey: 'warlord',
    mapX: MAP_COORDS[3][0],
    mapY: MAP_COORDS[3][1]
  },
  {
    id: 3,
    realmId: 1,
    stage: 5,
    name: 'TEMIR KOLOSS',
    title: 'Po‘lat Qo‘rg‘on',
    hp: 24,
    xp: 270,
    unlockLevel: 5,
    difficulty: "O'rta",
    lore: 'Og‘ir zirhli ulkan dev. Kritik zarbalar uning qalqonini parchalaydi.',
    timeLimit: 80,
    reward: 20,
    artKey: 'golem',
    mapX: MAP_COORDS[4][0],
    mapY: MAP_COORDS[4][1]
  },
  {
    id: 15,
    realmId: 1,
    stage: 6,
    name: 'CHAQMOQ REYPER',
    title: 'Bo‘ron Jallodi',
    hp: 27,
    xp: 310,
    unlockLevel: 6,
    difficulty: "O'rta",
    lore: 'Chaqmoq tezligida uradi. Nafasni buzmasdan tempni ko‘tar!',
    timeLimit: 78,
    reward: 24,
    artKey: 'storm',
    mapX: MAP_COORDS[5][0],
    mapY: MAP_COORDS[5][1]
  },
  {
    id: 16,
    realmId: 1,
    stage: 7,
    name: 'QUTB SOHIBI',
    title: 'Muz Elchisi',
    hp: 30,
    xp: 350,
    unlockLevel: 7,
    difficulty: "O'rta",
    lore: 'Olov vodiysiga muzlikdan kelgan sovuq sinov.',
    timeLimit: 76,
    reward: 26,
    artKey: 'frost',
    mapX: MAP_COORDS[6][0],
    mapY: MAP_COORDS[6][1]
  },
  {
    id: 4,
    realmId: 1,
    stage: 8,
    name: 'INFERNO AJDAR',
    title: 'Olov Qanoti',
    hp: 34,
    xp: 410,
    unlockLevel: 8,
    difficulty: "O'rta",
    lore: 'Nafasi temirni eritadi. G‘azab bosqichida ehtiyot bo‘l!',
    timeLimit: 74,
    reward: 30,
    artKey: 'dragon',
    mapX: MAP_COORDS[7][0],
    mapY: MAP_COORDS[7][1]
  },
  {
    id: 17,
    realmId: 1,
    stage: 9,
    name: 'KOSMIK SOQCHI',
    title: 'Yulduz Darvozaboni',
    hp: 38,
    xp: 470,
    unlockLevel: 9,
    difficulty: "O'rta",
    lore: 'Qal’a ostonasidagi sirli soqchi. Uni yengib boshliqqa yo‘l och!',
    timeLimit: 72,
    reward: 35,
    artKey: 'void',
    mapX: MAP_COORDS[8][0],
    mapY: MAP_COORDS[8][1]
  },
  {
    id: 18,
    realmId: 1,
    stage: 10,
    isRealmBoss: true,
    name: 'VULQON TITANI',
    title: 'Kul Vodiysi Hukmdori',
    hp: 44,
    xp: 600,
    unlockLevel: 10,
    difficulty: 'Qiyin',
    lore: '1-XARITA BOSSI! Uni yeng va Muzlik Qal’asiga darvoza ochiladi.',
    timeLimit: 75,
    reward: 60,
    artKey: 'titan',
    mapX: MAP_COORDS[9][0],
    mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 2: MUZLIK QAL'ASI (11–20) ───────────────────────────────────────
  {
    id: 19,
    realmId: 2,
    stage: 1,
    name: 'QOR ARVOHI',
    title: 'Muz Qo‘riqchisi',
    hp: 46,
    xp: 650,
    unlockLevel: 11,
    difficulty: "O'rta",
    lore: 'Bo‘ron ichida ko‘rinmay qoladi. Har bir repni qat’iy bajar.',
    timeLimit: 72,
    reward: 42,
    artKey: 'frost',
    mapX: MAP_COORDS[0][0],
    mapY: MAP_COORDS[0][1]
  },
  {
    id: 5,
    realmId: 2,
    stage: 2,
    name: 'MANGULIK RITSARI',
    title: 'Qabriston Sardori',
    hp: 49,
    xp: 700,
    unlockLevel: 12,
    difficulty: "O'rta",
    lore: 'Sovuq qilichi po‘latdan qattiq. Komboni uzmaslik — kalit.',
    timeLimit: 70,
    reward: 46,
    artKey: 'bone',
    mapX: MAP_COORDS[1][0],
    mapY: MAP_COORDS[1][1]
  },
  {
    id: 20,
    realmId: 2,
    stage: 3,
    name: 'OBSIDIAN BO‘RI',
    title: 'Qoya Yirtqichi',
    hp: 52,
    xp: 760,
    unlockLevel: 13,
    difficulty: 'Qiyin',
    lore: 'Tezkor sakrashlari bilan tinim bermaydi. Tempni tushirma!',
    timeLimit: 68,
    reward: 50,
    artKey: 'beast',
    mapX: MAP_COORDS[2][0],
    mapY: MAP_COORDS[2][1]
  },
  {
    id: 21,
    realmId: 2,
    stage: 4,
    name: 'QO‘RG‘ON SARKARDASI',
    title: 'Shimol Generali',
    hp: 55,
    xp: 820,
    unlockLevel: 14,
    difficulty: 'Qiyin',
    lore: 'Muzlik armiyasining bosh qo‘mondoni. Qattiq jang kutyapti.',
    timeLimit: 68,
    reward: 55,
    artKey: 'warlord',
    mapX: MAP_COORDS[3][0],
    mapY: MAP_COORDS[3][1]
  },
  {
    id: 6,
    realmId: 2,
    stage: 5,
    name: 'QUTB KOLOSSI',
    title: 'Muzlik Tog‘i',
    hp: 58,
    xp: 900,
    unlockLevel: 15,
    difficulty: 'Qiyin',
    lore: 'Har bir qadami qoyalarni larzaga soladi.',
    timeLimit: 66,
    reward: 60,
    artKey: 'golem',
    mapX: MAP_COORDS[4][0],
    mapY: MAP_COORDS[4][1]
  },
  {
    id: 22,
    realmId: 2,
    stage: 6,
    name: 'ZULMAT QO‘RIQCHISI',
    title: 'Qora Soya',
    hp: 62,
    xp: 980,
    unlockLevel: 16,
    difficulty: 'Qiyin',
    lore: 'Aurora ostida yashiringan sirli qotil.',
    timeLimit: 65,
    reward: 65,
    artKey: 'shadow',
    mapX: MAP_COORDS[5][0],
    mapY: MAP_COORDS[5][1]
  },
  {
    id: 23,
    realmId: 2,
    stage: 7,
    name: 'MOMAQALDIROQ ONI',
    title: 'Samoviy Jallod',
    hp: 65,
    xp: 1080,
    unlockLevel: 17,
    difficulty: 'Qiyin',
    lore: 'Yashin bilan qurollangan shafqatsiz jangchi.',
    timeLimit: 64,
    reward: 72,
    artKey: 'storm',
    mapX: MAP_COORDS[6][0],
    mapY: MAP_COORDS[6][1]
  },
  {
    id: 7,
    realmId: 2,
    stage: 8,
    name: 'MUZ AJDARHOSI',
    title: 'Qorlar Hojasi',
    hp: 68,
    xp: 1200,
    unlockLevel: 18,
    difficulty: 'Qiyin',
    lore: 'Buzilgan qanotlari ham butun qal’ani larzaga keltiradi.',
    timeLimit: 62,
    reward: 80,
    artKey: 'dragon',
    mapX: MAP_COORDS[7][0],
    mapY: MAP_COORDS[7][1]
  },
  {
    id: 24,
    realmId: 2,
    stage: 9,
    name: 'ABADIY KUZATUVCHI',
    title: 'Vaqt Soyasi',
    hp: 72,
    xp: 1350,
    unlockLevel: 19,
    difficulty: 'Ekstremal',
    lore: 'Yulduzlar nuri bilan himoyalangan so‘nggi soqchi.',
    timeLimit: 60,
    reward: 90,
    artKey: 'void',
    mapX: MAP_COORDS[8][0],
    mapY: MAP_COORDS[8][1]
  },
  {
    id: 25,
    realmId: 2,
    stage: 10,
    isRealmBoss: true,
    name: 'MUZ IMPERATORI',
    title: 'Muzlik Qal’asi Hukmdori',
    hp: 78,
    xp: 1700,
    unlockLevel: 20,
    difficulty: 'Ekstremal',
    lore: '2-XARITA BOSSI! Uni yeng va Chaqmoq Taxtiga yo‘l ochiladi!',
    timeLimit: 65,
    reward: 140,
    artKey: 'titan',
    mapX: MAP_COORDS[9][0],
    mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 3: CHAQMOQ TAXTI (21–30) ────────────────────────────────────────
  {
    id: 8,
    realmId: 3,
    stage: 1,
    name: 'YASHIN JALLODI',
    title: 'Osmon Qorovuli',
    hp: 80,
    xp: 1850,
    unlockLevel: 22,
    difficulty: 'Ekstremal',
    lore: 'Osmondagi qal’aning ilk himoyachisi. Tez va kuchli!',
    timeLimit: 62,
    reward: 100,
    artKey: 'storm',
    mapX: MAP_COORDS[0][0],
    mapY: MAP_COORDS[0][1]
  },
  {
    id: 26,
    realmId: 3,
    stage: 2,
    name: 'ZULMAT SHAHZODASI',
    title: 'Tungi Merosxo‘r',
    hp: 84,
    xp: 2000,
    unlockLevel: 24,
    difficulty: 'Ekstremal',
    lore: 'Soya ichidan chiqib komboni sindirishga urinadi.',
    timeLimit: 60,
    reward: 112,
    artKey: 'shadow',
    mapX: MAP_COORDS[1][0],
    mapY: MAP_COORDS[1][1]
  },
  {
    id: 9,
    realmId: 3,
    stage: 3,
    name: 'ECLIPSE SHIR',
    title: 'Quyosh Yutuvchi',
    hp: 88,
    xp: 2200,
    unlockLevel: 26,
    difficulty: 'Ekstremal',
    lore: 'Chaqmoq bilan yonayotgan afsonaviy yirtqich.',
    timeLimit: 58,
    reward: 125,
    artKey: 'beast',
    mapX: MAP_COORDS[2][0],
    mapY: MAP_COORDS[2][1]
  },
  {
    id: 27,
    realmId: 3,
    stage: 4,
    name: 'VAQT YIRUVCHISI',
    title: 'Abadiy Suyak',
    hp: 90,
    xp: 2400,
    unlockLevel: 28,
    difficulty: 'Ekstremal',
    lore: 'Soniya va kuchni o‘z foydasiga aylantiradi.',
    timeLimit: 56,
    reward: 138,
    artKey: 'bone',
    mapX: MAP_COORDS[3][0],
    mapY: MAP_COORDS[3][1]
  },
  {
    id: 28,
    realmId: 3,
    stage: 5,
    name: 'SAMO GLADIATORI',
    title: 'Yulduz Sarkardasi',
    hp: 94,
    xp: 2650,
    unlockLevel: 31,
    difficulty: 'Ekstremal',
    lore: 'Minglab janglarda mag‘lub bo‘lmagan afsonaviy sarkarda.',
    timeLimit: 56,
    reward: 150,
    artKey: 'warlord',
    mapX: MAP_COORDS[4][0],
    mapY: MAP_COORDS[4][1]
  },
  {
    id: 10,
    realmId: 3,
    stage: 6,
    name: 'QORA YULDUZ GOLEM',
    title: 'Og‘irlik Hukmdori',
    hp: 98,
    xp: 2950,
    unlockLevel: 34,
    difficulty: 'Afsona',
    lore: 'Qal’a devorlaridan yasalgan yengilmas koloss.',
    timeLimit: 55,
    reward: 165,
    artKey: 'golem',
    mapX: MAP_COORDS[5][0],
    mapY: MAP_COORDS[5][1]
  },
  {
    id: 29,
    realmId: 3,
    stage: 7,
    name: 'APOKALIPSIS AJDARI',
    title: 'Qiyomat Qanoti',
    hp: 102,
    xp: 3300,
    unlockLevel: 38,
    difficulty: 'Afsona',
    lore: 'Olov va chaqmoqni birlashtirgan so‘nggi ajdarho.',
    timeLimit: 54,
    reward: 185,
    artKey: 'dragon',
    mapX: MAP_COORDS[6][0],
    mapY: MAP_COORDS[6][1]
  },
  {
    id: 11,
    realmId: 3,
    stage: 8,
    name: 'XUDOLAR QOTILI',
    title: 'Muzlash Qismati',
    hp: 108,
    xp: 3800,
    unlockLevel: 42,
    difficulty: 'Afsona',
    lore: 'Eng buyuk jangchilar ham undan oldin chekingan.',
    timeLimit: 52,
    reward: 210,
    artKey: 'frost',
    mapX: MAP_COORDS[7][0],
    mapY: MAP_COORDS[7][1]
  },
  {
    id: 30,
    realmId: 3,
    stage: 9,
    name: 'OLIY TITAN',
    title: 'Chaqmoq Cho‘qqisi',
    hp: 114,
    xp: 4400,
    unlockLevel: 46,
    difficulty: 'Afsona',
    lore: 'Koinot Hukmdori oldidagi so‘nggi bahaybat sinov.',
    timeLimit: 52,
    reward: 240,
    artKey: 'titan',
    mapX: MAP_COORDS[8][0],
    mapY: MAP_COORDS[8][1]
  },
  {
    id: 12,
    realmId: 3,
    stage: 10,
    isRealmBoss: true,
    name: 'KOINOT HUKMDORI',
    title: 'Pushup Legends Final Boss',
    hp: 125,
    xp: 6000,
    unlockLevel: 50,
    difficulty: 'Afsona',
    lore: '3-XARITA BOSSI! Uni yeng va Qonli Cho‘l xaritasiga darvoza ochiladi!',
    timeLimit: 55,
    reward: 350,
    artKey: 'void',
    mapX: MAP_COORDS[9][0],
    mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 4: QONLI CHO'L (31–40) ─────────────────────────────────────────
  {
    id: 31,
    realmId: 4,
    stage: 1,
    name: 'QUM QOTILI',
    title: 'Bo‘ron Soyasi',
    hp: 130,
    xp: 6500,
    unlockLevel: 52,
    difficulty: 'Ekstremal',
    lore: 'Qizil qum bo‘ronidan to‘satdan zarba beruvchi jangchi.',
    timeLimit: 60,
    reward: 260,
    artKey: 'shadow',
    mapX: MAP_COORDS[0][0],
    mapY: MAP_COORDS[0][1]
  },
  {
    id: 32,
    realmId: 4,
    stage: 2,
    name: 'MIS GLADIATORI',
    title: 'Cho‘l Qamoqxonachisi',
    hp: 136,
    xp: 7000,
    unlockLevel: 54,
    difficulty: 'Ekstremal',
    lore: 'Yuzlab janglardan o‘tgan qattiq temir sarkarda.',
    timeLimit: 58,
    reward: 280,
    artKey: 'warlord',
    mapX: MAP_COORDS[1][0],
    mapY: MAP_COORDS[1][1]
  },
  {
    id: 33,
    realmId: 4,
    stage: 3,
    name: 'BARXAN YIRTQICHI',
    title: 'Olovli Arslon',
    hp: 142,
    xp: 7600,
    unlockLevel: 56,
    difficulty: 'Ekstremal',
    lore: 'Qizib turgan qumlarda yashovchi afsonaviy mahluq.',
    timeLimit: 58,
    reward: 300,
    artKey: 'beast',
    mapX: MAP_COORDS[2][0],
    mapY: MAP_COORDS[2][1]
  },
  {
    id: 34,
    realmId: 4,
    stage: 4,
    name: 'OBELISK RITSARI',
    title: 'La’natlangan Suyak',
    hp: 148,
    xp: 8200,
    unlockLevel: 58,
    difficulty: 'Afsona',
    lore: 'Qora obelisklar kuchidan qayta tirilgan qadimiy ruh.',
    timeLimit: 56,
    reward: 325,
    artKey: 'bone',
    mapX: MAP_COORDS[3][0],
    mapY: MAP_COORDS[3][1]
  },
  {
    id: 35,
    realmId: 4,
    stage: 5,
    name: 'QUYOSH GOLEMI',
    title: 'Olovli Qoya',
    hp: 155,
    xp: 9000,
    unlockLevel: 60,
    difficulty: 'Afsona',
    lore: 'Cho‘l issig‘ida toblangan bahaybat tosh dev.',
    timeLimit: 56,
    reward: 350,
    artKey: 'golem',
    mapX: MAP_COORDS[4][0],
    mapY: MAP_COORDS[4][1]
  },
  {
    id: 36,
    realmId: 4,
    stage: 6,
    name: 'BO‘RON SULTONI',
    title: 'Yashin Qo‘mondoni',
    hp: 162,
    xp: 9800,
    unlockLevel: 63,
    difficulty: 'Afsona',
    lore: 'Qum va chaqmoqni aralashtirib hujum qiladi.',
    timeLimit: 55,
    reward: 380,
    artKey: 'storm',
    mapX: MAP_COORDS[5][0],
    mapY: MAP_COORDS[5][1]
  },
  {
    id: 37,
    realmId: 4,
    stage: 7,
    name: 'TUNGI MUZ SHOHI',
    title: 'Sovuq Sarob',
    hp: 168,
    xp: 10800,
    unlockLevel: 66,
    difficulty: 'Afsona',
    lore: 'Jazirama cho‘l kechasida paydo bo‘luvchi muz hukmdori.',
    timeLimit: 55,
    reward: 410,
    artKey: 'frost',
    mapX: MAP_COORDS[6][0],
    mapY: MAP_COORDS[6][1]
  },
  {
    id: 38,
    realmId: 4,
    stage: 8,
    name: 'SAHRO AJDARHOSI',
    title: 'Qonli Qanot',
    hp: 175,
    xp: 12000,
    unlockLevel: 69,
    difficulty: 'Afsona',
    lore: 'Osmondagi qizil bulutlarni yirtib uchuvchi ajdarho.',
    timeLimit: 54,
    reward: 450,
    artKey: 'dragon',
    mapX: MAP_COORDS[7][0],
    mapY: MAP_COORDS[7][1]
  },
  {
    id: 39,
    realmId: 4,
    stage: 9,
    name: 'SOYA IMPERATORI',
    title: 'Obelisk Qo‘riqchisi',
    hp: 182,
    xp: 13500,
    unlockLevel: 72,
    difficulty: 'Afsona',
    lore: 'Qonli Cho‘l boshlig‘idan oldingi so‘nggi to‘siq.',
    timeLimit: 54,
    reward: 500,
    artKey: 'void',
    mapX: MAP_COORDS[8][0],
    mapY: MAP_COORDS[8][1]
  },
  {
    id: 40,
    realmId: 4,
    stage: 10,
    isRealmBoss: true,
    name: 'QONLI TITAN',
    title: "Qonli Cho'l Hukmdori",
    hp: 195,
    xp: 16000,
    unlockLevel: 75,
    difficulty: 'Afsona',
    lore: '4-XARITA BOSSI! Uni yeng va Abadiyat Darvozasini och!',
    timeLimit: 58,
    reward: 700,
    artKey: 'titan',
    mapX: MAP_COORDS[9][0],
    mapY: MAP_COORDS[9][1]
  },

  // ─── REALM 5: ABADIYAT DARVOZASI (41–50) ───────────────────────────────────
  {
    id: 41,
    realmId: 5,
    stage: 1,
    name: 'ASTRAL QOROVUL',
    title: 'Yulduz Darvozasi',
    hp: 200,
    xp: 17500,
    unlockLevel: 77,
    difficulty: 'Afsona',
    lore: 'Portal ostonasida turgan yorug‘ va sovuq himoyachi.',
    timeLimit: 60,
    reward: 550,
    artKey: 'frost',
    mapX: MAP_COORDS[0][0],
    mapY: MAP_COORDS[0][1]
  },
  {
    id: 42,
    realmId: 5,
    stage: 2,
    name: 'NEBULA SOYASI',
    title: 'Tuman Qotili',
    hp: 210,
    xp: 19000,
    unlockLevel: 80,
    difficulty: 'Afsona',
    lore: 'Koinot changlari orasidan ko‘rinmay hujum qiladi.',
    timeLimit: 58,
    reward: 600,
    artKey: 'shadow',
    mapX: MAP_COORDS[1][0],
    mapY: MAP_COORDS[1][1]
  },
  {
    id: 43,
    realmId: 5,
    stage: 3,
    name: 'GALAKTIKA LICH',
    title: 'Vaqt Ustasi',
    hp: 220,
    xp: 21000,
    unlockLevel: 83,
    difficulty: 'Afsona',
    lore: 'Abadiy suyak va yashil yulduz energiyasidan yaralgan.',
    timeLimit: 58,
    reward: 650,
    artKey: 'bone',
    mapX: MAP_COORDS[2][0],
    mapY: MAP_COORDS[2][1]
  },
  {
    id: 44,
    realmId: 5,
    stage: 4,
    name: 'YULDUZ ARSLONI',
    title: 'Koinot Yirtqichi',
    hp: 230,
    xp: 23000,
    unlockLevel: 86,
    difficulty: 'Afsona',
    lore: 'Yorug‘lik tezligida uruvchi afsonaviy mahluq.',
    timeLimit: 56,
    reward: 700,
    artKey: 'beast',
    mapX: MAP_COORDS[3][0],
    mapY: MAP_COORDS[3][1]
  },
  {
    id: 45,
    realmId: 5,
    stage: 5,
    name: 'OLIY SARKARDA',
    title: 'Samoviy Gladiator',
    hp: 240,
    xp: 25500,
    unlockLevel: 89,
    difficulty: 'Afsona',
    lore: 'Yulduzlar oralig‘idagi minglab arenalar g‘olibi.',
    timeLimit: 56,
    reward: 760,
    artKey: 'warlord',
    mapX: MAP_COORDS[4][0],
    mapY: MAP_COORDS[4][1]
  },
  {
    id: 46,
    realmId: 5,
    stage: 6,
    name: 'KVANT KOLOSSI',
    title: 'Og‘irlik Dev',
    hp: 250,
    xp: 28000,
    unlockLevel: 92,
    difficulty: 'Afsona',
    lore: 'Qora tuynuk kuchi bilan to‘ldirilgan zirhli dev.',
    timeLimit: 56,
    reward: 820,
    artKey: 'golem',
    mapX: MAP_COORDS[5][0],
    mapY: MAP_COORDS[5][1]
  },
  {
    id: 47,
    realmId: 5,
    stage: 7,
    name: 'CHAQMOQ XUDOSI',
    title: 'Momaqaldiroq Hukmdori',
    hp: 262,
    xp: 31000,
    unlockLevel: 94,
    difficulty: 'Afsona',
    lore: 'Har bir chaqmoq zarbasi qal’ani titratadi.',
    timeLimit: 55,
    reward: 900,
    artKey: 'storm',
    mapX: MAP_COORDS[6][0],
    mapY: MAP_COORDS[6][1]
  },
  {
    id: 48,
    realmId: 5,
    stage: 8,
    name: 'OLOVLI FENIKS AJDAR',
    title: 'Abadiyat Qanoti',
    hp: 275,
    xp: 35000,
    unlockLevel: 96,
    difficulty: 'Afsona',
    lore: 'O‘chmas yulduz olovida yonuvchi ulkan ajdarho.',
    timeLimit: 55,
    reward: 1000,
    artKey: 'dragon',
    mapX: MAP_COORDS[7][0],
    mapY: MAP_COORDS[7][1]
  },
  {
    id: 49,
    realmId: 5,
    stage: 9,
    name: 'SAMO TITANI',
    title: 'So‘nggi Qo‘riqchi',
    hp: 288,
    xp: 40000,
    unlockLevel: 98,
    difficulty: 'Afsona',
    lore: 'Mutlaq Xudodan oldingi eng qudratli dev.',
    timeLimit: 58,
    reward: 1200,
    artKey: 'titan',
    mapX: MAP_COORDS[8][0],
    mapY: MAP_COORDS[8][1]
  },
  {
    id: 50,
    realmId: 5,
    stage: 10,
    isRealmBoss: true,
    name: 'ABADIYAT XUDOSI',
    title: 'Pushup God · 100-Daraja Sinovi',
    hp: 300,
    xp: 50000,
    unlockLevel: 100,
    difficulty: 'Afsona',
    lore: '5 xarita va 50 bossning eng oliy cho‘qqisi! Yeng va mutlaq afsonaga aylan.',
    timeLimit: 65,
    reward: 2000,
    artKey: 'void',
    mapX: MAP_COORDS[9][0],
    mapY: MAP_COORDS[9][1]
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
    default:
      return bossShadowImg;
  }
}

export const HERO_BACKDROP_URL = heroBackdropImg;
export const AUTH_KEY_ART_URL = authKeyArtImg;

/** Pure helper for daily reward curve (matches phase22 365-day progression) */
export function getDailyRewardForDay(day: number): { amount: number; isMilestone: boolean; milestoneName: string | null } {
  const d = Math.max(1, Math.min(365, Math.floor(day)));
  const milestones: Record<number, { amount: number; name: string }> = {
    7: { amount: 100, name: 'Birinchi Hafta' },
    14: { amount: 200, name: 'Ikki Haftalik Intizom' },
    30: { amount: 500, name: 'Temir Oy' },
    60: { amount: 900, name: 'Ikki Oylik Iroda' },
    100: { amount: 1500, name: 'Yuz Kunlik Jangchi' },
    180: { amount: 2500, name: 'Yarim Yil Afsonasi' },
    365: { amount: 10000, name: 'Mutlaq Chempion' }
  };
  if (milestones[d]) {
    return { amount: milestones[d].amount, isMilestone: true, milestoneName: milestones[d].name };
  }
  const base = 10 + Math.floor((d - 1) / 7) * 2;
  const wave = d % 7 === 0 ? 25 : (d % 3 === 0 ? 5 : 0);
  return { amount: Math.min(180, base + wave), isMilestone: false, milestoneName: null };
}

export function getBattlePassXpForLevel(level: number): number {
  return Math.max(100, level * 100);
}
