const avatarCinderImg = new URL('../assets/images/avatar_cinder_1798172374750.jpg', import.meta.url).href;
const avatarSparkImg = new URL('../assets/images/avatar_spark_1798172376002.jpg', import.meta.url).href;
const avatarZephyrImg = new URL('../assets/images/avatar_zephyr_1798172373717.jpg', import.meta.url).href;
const avatarToxinImg = new URL('../assets/images/avatar_toxin_1798172375373.jpg', import.meta.url).href;
const avatarPhoenixImg = new URL('../assets/images/avatar_phoenix_1798172374964.jpg', import.meta.url).href;
const avatarKitsuneImg = new URL('../assets/images/avatar_kitsune_1798172374756.jpg', import.meta.url).href;

const bossVoidImg = new URL('../assets/images/boss_void_emperor_1797837703469.jpg', import.meta.url).href;
const bossStormImg = new URL('../assets/images/boss_storm_reaper_1797837681241.jpg', import.meta.url).href;
const bossFrostImg = new URL('../assets/images/boss_frost_monarch_1797837681838.jpg', import.meta.url).href;
const bossWarlordImg = new URL('../assets/images/boss_blood_warlord_1797837679662.jpg', import.meta.url).href;
const bossShadowImg = new URL('../assets/images/boss_shadow_tier_1797834632204.jpg', import.meta.url).href;
const bossTitanImg = new URL('../assets/images/boss_ultimate_titan_1797834633256.jpg', import.meta.url).href;

export interface AvatarDef {
  id: string;
  name: string;
  tier: 'core' | 'pro';
  unlockLevel: number;
  accent: string;
  src: string;
  filter?: string;
}

export const DEFAULT_AVATAR_ID = 'cinder';

/**
 * 16 anime & mythic avatars matching the 4-column picker layout:
 * - 8 Core avatars (4 unlocked immediately at LVL 1, 4 unlocked early at LVL 3..12)
 * - 8 Legends Pro avatars (unlocked via higher levels LVL 15..85 or active VIP)
 */
export const AVATARS: AvatarDef[] = [
  // Row 1 — Starter (unlocked on first login)
  { id: 'cinder', name: 'Cinder', tier: 'core', unlockLevel: 1, accent: '#FF5C1A', src: avatarCinderImg },
  { id: 'spark', name: 'Spark', tier: 'core', unlockLevel: 1, accent: '#38BDF8', src: avatarSparkImg },
  { id: 'zephyr', name: 'Zephyr', tier: 'core', unlockLevel: 1, accent: '#34D399', src: avatarZephyrImg },
  { id: 'toxin', name: 'Toxin', tier: 'core', unlockLevel: 1, accent: '#A855F7', src: avatarToxinImg },

  // Row 2 — Early level progression unlocks
  {
    id: 'sol',
    name: 'Sol',
    tier: 'core',
    unlockLevel: 3,
    accent: '#FACC15',
    src: avatarCinderImg,
    filter: 'hue-rotate(28deg) saturate(1.18) brightness(1.06)'
  },
  {
    id: 'glacier',
    name: 'Glacier',
    tier: 'core',
    unlockLevel: 5,
    accent: '#67E8F9',
    src: avatarSparkImg,
    filter: 'hue-rotate(-24deg) saturate(0.95) brightness(1.12) contrast(1.05)'
  },
  {
    id: 'drift',
    name: 'Drift',
    tier: 'core',
    unlockLevel: 8,
    accent: '#F59E0B',
    src: avatarZephyrImg,
    filter: 'hue-rotate(-96deg) saturate(1.12) brightness(1.02)'
  },
  {
    id: 'rift',
    name: 'Rift',
    tier: 'core',
    unlockLevel: 12,
    accent: '#E879F9',
    src: avatarToxinImg,
    filter: 'hue-rotate(55deg) saturate(1.22) contrast(1.06)'
  },

  // Legends Pro — High-level & Pro prestige portraits
  { id: 'phoenix', name: 'Phoenix', tier: 'pro', unlockLevel: 15, accent: '#F97316', src: avatarPhoenixImg },
  { id: 'kitsune', name: 'Kitsune', tier: 'pro', unlockLevel: 20, accent: '#FB7185', src: avatarKitsuneImg },
  { id: 'emperor', name: 'Emperor', tier: 'pro', unlockLevel: 28, accent: '#C084FC', src: bossVoidImg },
  { id: 'reaper', name: 'Reaper', tier: 'pro', unlockLevel: 35, accent: '#38BDF8', src: bossStormImg },
  { id: 'valkyrie', name: 'Frost King', tier: 'pro', unlockLevel: 45, accent: '#7DD3FC', src: bossFrostImg },
  { id: 'overlord', name: 'Warlord', tier: 'pro', unlockLevel: 55, accent: '#EF4444', src: bossWarlordImg },
  { id: 'phantom', name: 'Shadow', tier: 'pro', unlockLevel: 70, accent: '#A78BFA', src: bossShadowImg },
  { id: 'titan', name: 'Titan', tier: 'pro', unlockLevel: 85, accent: '#EAB308', src: bossTitanImg }
];

export const CORE_AVATARS = AVATARS.filter((a) => a.tier === 'core');
export const PRO_AVATARS = AVATARS.filter((a) => a.tier === 'pro');

export function getAvatarById(id?: string | null): AvatarDef {
  if (!id) return AVATARS[0];
  return AVATARS.find((a) => a.id === id) ?? AVATARS[0];
}

export function isAvatarUnlocked(avatar: AvatarDef, level: number, isVip = false): boolean {
  if (avatar.unlockLevel <= 1) return true;
  if (isVip && avatar.tier === 'pro') return true;
  return level >= avatar.unlockLevel;
}

export interface DuelTier {
  id: 'rookie' | 'fighter' | 'veteran' | 'legend';
  minLevel: number;
  maxLevel: number;
  reps: number[];
  stakes: number[];
  defaultReps: number;
  defaultStake: number;
}

export const DUEL_TIERS: DuelTier[] = [
  {
    id: 'rookie',
    minLevel: 1,
    maxLevel: 5,
    reps: [5, 10, 15, 20],
    stakes: [0, 5, 10, 20],
    defaultReps: 10,
    defaultStake: 5
  },
  {
    id: 'fighter',
    minLevel: 6,
    maxLevel: 15,
    reps: [10, 15, 20, 30],
    stakes: [0, 10, 20, 40],
    defaultReps: 15,
    defaultStake: 10
  },
  {
    id: 'veteran',
    minLevel: 16,
    maxLevel: 35,
    reps: [15, 20, 30, 50],
    stakes: [0, 15, 30, 60],
    defaultReps: 20,
    defaultStake: 15
  },
  {
    id: 'legend',
    minLevel: 36,
    maxLevel: 100,
    reps: [20, 30, 50, 75],
    stakes: [0, 25, 50, 100],
    defaultReps: 30,
    defaultStake: 25
  }
];

export function getDuelTierForLevel(level: number): DuelTier {
  const safe = Math.max(1, Math.floor(level || 1));
  return DUEL_TIERS.find((t) => safe >= t.minLevel && safe <= t.maxLevel) ?? DUEL_TIERS[DUEL_TIERS.length - 1];
}

export interface DemoOpponent {
  name: string;
  username: string;
  avatarId: string;
  level: number;
}

const DEMO_OPPONENT_POOL: DemoOpponent[] = [
  { name: 'Temur Qodirov', username: 'temur_apex', avatarId: 'cinder', level: 4 },
  { name: 'Malika Karimova', username: 'spark_pro', avatarId: 'spark', level: 7 },
  { name: 'Sardor Alimov', username: 'zephyr_uz', avatarId: 'zephyr', level: 11 },
  { name: 'Bekzod Ergashev', username: 'shadow_tox', avatarId: 'toxin', level: 16 },
  { name: 'Dilshod Rustamov', username: 'solar_iron', avatarId: 'sol', level: 22 },
  { name: 'Aziz Normurodov', username: 'kitsune_x', avatarId: 'kitsune', level: 30 },
  { name: 'Shohruh Vohidov', username: 'phoenix_king', avatarId: 'phoenix', level: 44 }
];

export function pickDemoGlobalOpponent(playerLevel: number, seed = Math.random()): DemoOpponent {
  const safeLvl = Math.max(1, Math.round(playerLevel || 1));
  const idx = Math.floor(Math.max(0, Math.min(0.9999, seed)) * DEMO_OPPONENT_POOL.length);
  const picked = DEMO_OPPONENT_POOL[idx];
  const offset = Math.round((seed - 0.5) * 4);
  const matchedLevel = Math.max(1, Math.min(100, safeLvl + offset));
  return { ...picked, level: matchedLevel };
}
