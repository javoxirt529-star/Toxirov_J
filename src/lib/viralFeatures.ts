import { getBossArtworkUrl, type BossArtKey } from '../levels';

/* =========================================================
 * #5  100-DAY "IRON BODY" STREAK FRAMES
 * ========================================================= */
export interface StreakFrameDef {
  days: number;
  id: string;
  labelUz: string;
  labelRu: string;
  labelEn: string;
  titleUz: string;
  titleRu: string;
  titleEn: string;
  ringColor: string;
  glowColor: string;
  secondaryColor: string;
}

export const STREAK_FRAMES: StreakFrameDef[] = [
  {
    days: 7,
    id: 'bronze_spark',
    labelUz: '7 kun',
    labelRu: '7 дней',
    labelEn: '7 days',
    titleUz: 'Bronza Uchqun',
    titleRu: 'Бронзовая Искра',
    titleEn: 'Bronze Spark',
    ringColor: '#CD7F32',
    glowColor: 'rgba(205, 127, 50, 0.45)',
    secondaryColor: '#F59E0B'
  },
  {
    days: 14,
    id: 'iron_will',
    labelUz: '14 kun',
    labelRu: '14 дней',
    labelEn: '14 days',
    titleUz: 'Temir Iroda',
    titleRu: 'Железная Воля',
    titleEn: 'Iron Will',
    ringColor: '#94A3B8',
    glowColor: 'rgba(148, 163, 184, 0.5)',
    secondaryColor: '#E2E8F0'
  },
  {
    days: 30,
    id: 'ember_lord',
    labelUz: '30 kun',
    labelRu: '30 дней',
    labelEn: '30 days',
    titleUz: 'Olovli Jangchi',
    titleRu: 'Огненный Воин',
    titleEn: 'Ember Warrior',
    ringColor: '#FF5C1A',
    glowColor: 'rgba(255, 92, 26, 0.55)',
    secondaryColor: '#FDE047'
  },
  {
    days: 60,
    id: 'storm_titan',
    labelUz: '60 kun',
    labelRu: '60 дней',
    labelEn: '60 days',
    titleUz: 'Bo‘ron Titani',
    titleRu: 'Титан Бури',
    titleEn: 'Storm Titan',
    ringColor: '#38BDF8',
    glowColor: 'rgba(56, 189, 248, 0.58)',
    secondaryColor: '#A78BFA'
  },
  {
    days: 100,
    id: 'iron_body_legend',
    labelUz: '100 kun',
    labelRu: '100 дней',
    labelEn: '100 days',
    titleUz: 'Temir Tana Afsonasi',
    titleRu: 'Легенда Стального Тела',
    titleEn: 'Iron Body Legend',
    ringColor: '#EAB308',
    glowColor: 'rgba(234, 179, 8, 0.72)',
    secondaryColor: '#FF5C1A'
  }
];

export function getUnlockedStreakFrame(bestStreak: number): StreakFrameDef | null {
  let chosen: StreakFrameDef | null = null;
  for (const frame of STREAK_FRAMES) {
    if (bestStreak >= frame.days) chosen = frame;
  }
  return chosen;
}

export function getNextStreakFrame(bestStreak: number): StreakFrameDef | null {
  return STREAK_FRAMES.find((f) => bestStreak < f.days) ?? null;
}

/* =========================================================
 * #6  LINK CHALLENGE (?challenge=...)
 * ========================================================= */
export interface LinkChallengePayload {
  creator: string;
  reps: number;
  timeSec: number;
  bossName?: string;
  level?: number;
  createdAt: number;
}

export function encodeLinkChallenge(payload: LinkChallengePayload): string {
  const safe: LinkChallengePayload = {
    creator: (payload.creator || 'Jangchi').slice(0, 24).replace(/[^\w\s-]/gi, '').trim() || 'Jangchi',
    reps: Math.max(5, Math.min(500, Math.round(payload.reps))),
    timeSec: Math.max(15, Math.min(300, Math.round(payload.timeSec))),
    bossName: payload.bossName ? payload.bossName.slice(0, 32) : undefined,
    level: payload.level ? Math.max(1, Math.min(100, Math.round(payload.level))) : undefined,
    createdAt: payload.createdAt || Date.now()
  };
  const json = JSON.stringify(safe);
  const b64 =
    typeof btoa === 'function'
      ? btoa(unescape(encodeURIComponent(json)))
      : Buffer.from(json, 'utf-8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeLinkChallenge(raw: string | null | undefined): LinkChallengePayload | null {
  if (!raw || raw.length > 400) return null;
  try {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const full = padded + '='.repeat(padLen);
    const json =
      typeof atob === 'function'
        ? decodeURIComponent(escape(atob(full)))
        : Buffer.from(full, 'base64').toString('utf-8');
    const parsed = JSON.parse(json) as Partial<LinkChallengePayload>;
    if (!parsed || typeof parsed.reps !== 'number' || typeof parsed.timeSec !== 'number') return null;
    if (parsed.reps < 5 || parsed.reps > 500 || parsed.timeSec < 15 || parsed.timeSec > 300) return null;
    return {
      creator: String(parsed.creator || 'Jangchi').slice(0, 24),
      reps: Math.round(parsed.reps),
      timeSec: Math.round(parsed.timeSec),
      bossName: parsed.bossName ? String(parsed.bossName).slice(0, 32) : undefined,
      level: typeof parsed.level === 'number' ? Math.max(1, Math.min(100, Math.round(parsed.level))) : undefined,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now()
    };
  } catch {
    return null;
  }
}

export function buildChallengeShareUrl(payload: LinkChallengePayload): string {
  const token = encodeLinkChallenge(payload);
  return `https://toxirov-j.netlify.app/?challenge=${token}`;
}

/* =========================================================
 * #8  SURVIVAL WAVE MODE (Endless escalating mini-bosses)
 * ========================================================= */
export interface SurvivalWaveDef {
  wave: number;
  name: string;
  hp: number;
  bonusTimeSec: number;
  yadroReward: number;
  artKey: BossArtKey;
}

const SURVIVAL_ART_CYCLE: BossArtKey[] = ['shadow', 'bone', 'beast', 'warlord', 'golem', 'storm', 'frost', 'dragon', 'void', 'titan'];
const SURVIVAL_NAMES = [
  'KUL SOYASI',
  'SUYAK SOQCHISI',
  'TOSH YIRTQICH',
  'QON SARKARDASI',
  'TEMIR GOLEM',
  'CHAQMOQ O‘ROG‘I',
  'MUZ HUKMDORI',
  'AJDARHO POSBONI',
  'BO‘SHLIQ IMPERATORI',
  'ABADIY TITAN'
];

export function getSurvivalWave(wave: number): SurvivalWaveDef {
  const w = Math.max(1, Math.floor(wave));
  const idx = (w - 1) % SURVIVAL_NAMES.length;
  return {
    wave: w,
    name: `${SURVIVAL_NAMES[idx]} ${w > 10 ? `MK-${Math.ceil(w / 10)}` : ''}`.trim(),
    hp: 6 + (w - 1) * 3,
    bonusTimeSec: Math.max(14, 24 - Math.floor((w - 1) / 3)),
    yadroReward: 2 + Math.floor(w / 2),
    artKey: SURVIVAL_ART_CYCLE[idx]
  };
}

/* =========================================================
 * #9  SECRET WEEKEND BONUS BOSSES (Fri & Sat 2-hour window)
 * ========================================================= */
export interface WeekendBonusBossStatus {
  active: boolean;
  windowStartMs: number;
  windowEndMs: number;
  remainingSec: number;
  startsInSec: number;
  bossName: string;
  artUrl: string;
  artKey: BossArtKey;
  hp: number;
  timeLimitSec: number;
  baseYadro: number;
  bonusMultiplier: 2;
  windowKey: string;
}

const BONUS_WINDOW_HOUR_START = 19; // 19:00 local time
const BONUS_WINDOW_DURATION_HOURS = 2; // 19:00 - 21:00 (2 hours)

const WEEKEND_BOSS_POOL: { name: string; artKey: BossArtKey; hp: number; timeLimitSec: number; baseYadro: number }[] = [
  { name: 'OLTIN AJDARHO SOYASI', artKey: 'dragon', hp: 36, timeLimitSec: 95, baseYadro: 24 },
  { name: 'BO‘RON ARSLONI', artKey: 'storm', hp: 40, timeLimitSec: 100, baseYadro: 28 },
  { name: 'MUZ IMPERATORI', artKey: 'frost', hp: 42, timeLimitSec: 105, baseYadro: 30 },
  { name: 'ZULMAT TITANI', artKey: 'void', hp: 45, timeLimitSec: 110, baseYadro: 35 }
];

export function getWeekendBonusBossStatus(nowMs = Date.now()): WeekendBonusBossStatus {
  const now = new Date(nowMs);
  const day = now.getDay(); // 5 = Fri, 6 = Sat
  const weekSeed = Math.floor(nowMs / (7 * 86400 * 1000));
  const picked = WEEKEND_BOSS_POOL[Math.abs(weekSeed) % WEEKEND_BOSS_POOL.length];

  // Check if currently inside Fri/Sat 19:00–21:00
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), BONUS_WINDOW_HOUR_START, 0, 0, 0).getTime();
  const todayEnd = todayStart + BONUS_WINDOW_DURATION_HOURS * 3600 * 1000;

  if ((day === 5 || day === 6) && nowMs >= todayStart && nowMs < todayEnd) {
    const windowKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return {
      active: true,
      windowStartMs: todayStart,
      windowEndMs: todayEnd,
      remainingSec: Math.max(0, Math.floor((todayEnd - nowMs) / 1000)),
      startsInSec: 0,
      bossName: picked.name,
      artUrl: getBossArtworkUrl(picked.artKey),
      artKey: picked.artKey,
      hp: picked.hp,
      timeLimitSec: picked.timeLimitSec,
      baseYadro: picked.baseYadro,
      bonusMultiplier: 2,
      windowKey
    };
  }

  // Otherwise find next Fri/Sat 19:00 local window
  let daysAhead = 0;
  for (let d = 0; d <= 7; d++) {
    const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, BONUS_WINDOW_HOUR_START, 0, 0, 0);
    const cd = candidate.getDay();
    if ((cd === 5 || cd === 6) && candidate.getTime() > nowMs) {
      daysAhead = d;
      break;
    }
  }
  const nextStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, BONUS_WINDOW_HOUR_START, 0, 0, 0).getTime();
  const nextEnd = nextStart + BONUS_WINDOW_DURATION_HOURS * 3600 * 1000;
  const nextDate = new Date(nextStart);
  const windowKey = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`;

  return {
    active: false,
    windowStartMs: nextStart,
    windowEndMs: nextEnd,
    remainingSec: 0,
    startsInSec: Math.max(0, Math.floor((nextStart - nowMs) / 1000)),
    bossName: picked.name,
    artUrl: getBossArtworkUrl(picked.artKey),
    artKey: picked.artKey,
    hp: picked.hp,
    timeLimitSec: picked.timeLimitSec,
    baseYadro: picked.baseYadro,
    bonusMultiplier: 2,
    windowKey
  };
}

/* =========================================================
 * #10  90-DAY ACTIVITY HEATMAP & PERSONAL RECORDS
 * ========================================================= */
export interface ViralActivityStore {
  /** YYYY-MM-DD -> real push-up reps that day */
  dailyReps: Record<string, number>;
  bestSingleRunReps: number;
  bestCombo: number;
  bestSurvivalWave: number;
  bestSurvivalReps: number;
  weekendBossClearedKeys: string[];
}

const DEFAULT_ACTIVITY: ViralActivityStore = {
  dailyReps: {},
  bestSingleRunReps: 0,
  bestCombo: 0,
  bestSurvivalWave: 0,
  bestSurvivalReps: 0,
  weekendBossClearedKeys: []
};

function activityKey(userId: string): string {
  return `pl_viral_activity_v1_${userId || 'anon'}`;
}

export function dateKeyIso(ms = Date.now()): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function loadViralActivity(userId: string): ViralActivityStore {
  try {
    const raw = localStorage.getItem(activityKey(userId));
    if (!raw) return { ...DEFAULT_ACTIVITY, dailyReps: {}, weekendBossClearedKeys: [] };
    const parsed = JSON.parse(raw) as Partial<ViralActivityStore>;
    return {
      dailyReps: parsed.dailyReps && typeof parsed.dailyReps === 'object' ? { ...parsed.dailyReps } : {},
      bestSingleRunReps: Number(parsed.bestSingleRunReps) || 0,
      bestCombo: Number(parsed.bestCombo) || 0,
      bestSurvivalWave: Number(parsed.bestSurvivalWave) || 0,
      bestSurvivalReps: Number(parsed.bestSurvivalReps) || 0,
      weekendBossClearedKeys: Array.isArray(parsed.weekendBossClearedKeys) ? parsed.weekendBossClearedKeys.slice(-20) : []
    };
  } catch {
    return { ...DEFAULT_ACTIVITY, dailyReps: {}, weekendBossClearedKeys: [] };
  }
}

export function saveViralActivity(userId: string, store: ViralActivityStore): void {
  try {
    localStorage.setItem(activityKey(userId), JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export function recordActivitySession(
  userId: string,
  payload: {
    reps: number;
    combo?: number;
    survivalWave?: number;
    weekendWindowKey?: string;
  },
  nowMs = Date.now()
): { store: ViralActivityStore; newRecord: boolean } {
  const safeReps = Math.max(0, Math.floor(payload.reps));
  const store = loadViralActivity(userId);
  const key = dateKeyIso(nowMs);
  let newRecord = false;

  if (safeReps > 0) {
    store.dailyReps[key] = (store.dailyReps[key] ?? 0) + safeReps;
    if (safeReps > store.bestSingleRunReps) {
      store.bestSingleRunReps = safeReps;
      newRecord = true;
    }
  }
  if (payload.combo && payload.combo > store.bestCombo) {
    store.bestCombo = Math.floor(payload.combo);
  }
  if (payload.survivalWave && payload.survivalWave > store.bestSurvivalWave) {
    store.bestSurvivalWave = Math.floor(payload.survivalWave);
    newRecord = true;
  }
  if (payload.survivalWave && safeReps > store.bestSurvivalReps) {
    store.bestSurvivalReps = safeReps;
  }
  if (payload.weekendWindowKey && !store.weekendBossClearedKeys.includes(payload.weekendWindowKey)) {
    store.weekendBossClearedKeys = [...store.weekendBossClearedKeys, payload.weekendWindowKey].slice(-20);
  }

  saveViralActivity(userId, store);
  return { store, newRecord };
}

export interface HeatmapDay {
  date: string;
  reps: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export function buildHeatmap90Days(dailyReps: Record<string, number>, nowMs = Date.now()): HeatmapDay[] {
  const days: HeatmapDay[] = [];
  for (let i = 89; i >= 0; i--) {
    const key = dateKeyIso(nowMs - i * 86400 * 1000);
    const reps = Math.max(0, Math.floor(dailyReps[key] ?? 0));
    const level: 0 | 1 | 2 | 3 | 4 =
      reps === 0 ? 0 : reps < 20 ? 1 : reps < 45 ? 2 : reps < 80 ? 3 : 4;
    days.push({ date: key, reps, level });
  }
  return days;
}

export function countActiveDays(days: HeatmapDay[]): number {
  return days.filter((d) => d.reps > 0).length;
}
