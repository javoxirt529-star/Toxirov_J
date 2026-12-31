import { BOSSES, getBoss, type Boss } from '../levels';
import { GAME_CONFIG } from './gameConfig';

export interface WoundedBossState {
  bossId: number;
  remainingHp: number;
  originalHp: number;
  woundedAt: number;
  expiresAt: number;
  restEndsAt: number;
  totalRepsDealt: number;
  lastDefeatXp: number;
}

export interface ShadowTimeline {
  bossId: number;
  elapsedMs: number[];
  bestTimeMs: number;
  updatedAt: number;
}

export interface WeeklyRaidState {
  weekKey: string;
  bossId: number;
  targetHp: number;
  totalDamage: number;
  playerWeeklyDamage: number;
  dailyDate: string;
  playerDailyDamage: number;
}

export interface YaradorStore {
  wounded: WoundedBossState | null;
  defeatXpDate: string;
  defeatXpToday: number;
  stars: Record<number, number>;
  shadows: Record<number, ShadowTimeline>;
  raid: WeeklyRaidState;
  shieldUsedWeek: string | null;
}

export interface BossStarResult {
  stars: 1 | 2 | 3;
  timeRatio: number;
  perfectRatio: number;
  earnedTimeStar: boolean;
  earnedFormStar: boolean;
}

export interface RepQuality {
  isPerfect: boolean;
  minDownDeg: number;
  maxUpDeg: number;
}

const STORAGE_PREFIX = 'pl_yarador_v1_';
const RAID_TARGET_HP = 10000;

export function getTodayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getWeekKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  d.setUTCHours(0, 0, 0, 0);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWeeklyRaidBoss(nowMs: number = Date.now()): Boss {
  const realmBosses = BOSSES.filter((b) => b.isRealmBoss);
  const weekIdx = Math.floor(nowMs / (7 * 86400000));
  const pick = realmBosses[Math.abs(weekIdx) % realmBosses.length];
  return pick ?? BOSSES[0];
}

function createEmptyRaid(nowMs: number): WeeklyRaidState {
  const boss = getWeeklyRaidBoss(nowMs);
  return {
    weekKey: getWeekKey(nowMs),
    bossId: boss.id,
    targetHp: RAID_TARGET_HP,
    totalDamage: 0,
    playerWeeklyDamage: 0,
    dailyDate: getTodayKey(nowMs),
    playerDailyDamage: 0
  };
}

function createEmptyStore(nowMs: number): YaradorStore {
  return {
    wounded: null,
    defeatXpDate: getTodayKey(nowMs),
    defeatXpToday: 0,
    stars: {},
    shadows: {},
    raid: createEmptyRaid(nowMs),
    shieldUsedWeek: null
  };
}

function readRawStore(userId: string, nowMs: number = Date.now()): YaradorStore {
  const fallback = createEmptyStore(nowMs);
  if (typeof localStorage === 'undefined' || !userId) return fallback;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<YaradorStore>;
    const today = getTodayKey(nowMs);
    const week = getWeekKey(nowMs);
    const raid =
      parsed.raid && parsed.raid.weekKey === week
        ? {
            ...parsed.raid,
            dailyDate: today,
            playerDailyDamage: parsed.raid.dailyDate === today ? parsed.raid.playerDailyDamage || 0 : 0
          }
        : createEmptyRaid(nowMs);

    let wounded = parsed.wounded ?? null;
    if (wounded && (wounded.expiresAt <= nowMs || wounded.remainingHp <= 0)) {
      wounded = null;
    }

    return {
      wounded,
      defeatXpDate: today,
      defeatXpToday: parsed.defeatXpDate === today ? parsed.defeatXpToday || 0 : 0,
      stars: parsed.stars ?? {},
      shadows: parsed.shadows ?? {},
      raid,
      shieldUsedWeek: parsed.shieldUsedWeek ?? null
    };
  } catch {
    return fallback;
  }
}

function writeRawStore(userId: string, store: YaradorStore): void {
  if (typeof localStorage === 'undefined' || !userId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

/** Pure form check powered by GAME_CONFIG. */
export function isPerfectRepForm(minDownDeg: number, maxUpDeg: number): boolean {
  return (
    minDownDeg <= GAME_CONFIG.perfectElbowDownMaxDeg &&
    maxUpDeg >= GAME_CONFIG.perfectElbowUpMinDeg
  );
}

/** Pure damage calculation for a single counted real rep. */
export function getRepDamage(isPerfect: boolean): number {
  return isPerfect ? GAME_CONFIG.perfectRepDamage : 1;
}

/** Rest timer after defeat (interpolates cleanly between 60s and 90s). */
export function computeRestTimerSec(progressRatio: number): number {
  const clamped = Math.max(0, Math.min(1, progressRatio));
  const span = GAME_CONFIG.revengeRestMaxSec - GAME_CONFIG.revengeRestMinSec;
  return Math.round(GAME_CONFIG.revengeRestMinSec + clamped * span);
}

/** Proportional defeat XP capped by daily defeat XP limit. */
export function computeDefeatXp(
  bossXp: number,
  damageDealt: number,
  bossOriginalHp: number,
  defeatXpAlreadyToday: number
): number {
  if (bossXp <= 0 || damageDealt <= 0 || bossOriginalHp <= 0) return 0;
  const remainingCap = Math.max(0, GAME_CONFIG.defeatXpDailyCap - defeatXpAlreadyToday);
  if (remainingCap <= 0) return 0;
  const ratio = Math.min(1, damageDealt / bossOriginalHp);
  const raw = Math.round(bossXp * ratio * GAME_CONFIG.defeatXpMultiplier);
  return Math.max(1, Math.min(remainingCap, raw));
}

/** Revenge fight duration scales proportionally to remaining HP with a 30s floor. */
export function computeRevengeTimeLimit(
  fullTimeLimit: number,
  remainingHp: number,
  originalHp: number
): number {
  if (originalHp <= 0) return Math.max(GAME_CONFIG.revengeMinTimeSec, fullTimeLimit);
  const ratio = Math.max(0.1, Math.min(1, remainingHp / originalHp));
  return Math.max(GAME_CONFIG.revengeMinTimeSec, Math.round(fullTimeLimit * ratio));
}

/** Calculates 1-3 victory stars from remaining time ratio and clean-form ratio. */
export function computeBossStars(
  remainingTimeSec: number,
  timeLimitSec: number,
  perfectReps: number,
  totalReps: number
): BossStarResult {
  const timeRatio = timeLimitSec > 0 ? Math.max(0, Math.min(1, remainingTimeSec / timeLimitSec)) : 0;
  const perfectRatio = totalReps > 0 ? Math.max(0, Math.min(1, perfectReps / totalReps)) : 0;
  const earnedTimeStar = timeRatio >= GAME_CONFIG.star2RemainingTimeRatio;
  const earnedFormStar = perfectRatio >= GAME_CONFIG.star3PerfectRepRatio;
  const stars: 1 | 2 | 3 = earnedTimeStar && earnedFormStar ? 3 : earnedTimeStar ? 2 : 1;
  return { stars, timeRatio, perfectRatio, earnedTimeStar, earnedFormStar };
}

/** Returns shadow's damage count at a given elapsed time inside the fight. */
export function getShadowRepsAt(
  timeline: ShadowTimeline | null | undefined,
  elapsedMs: number,
  targetHp: number,
  timeLimitSec: number
): number {
  if (elapsedMs <= 0) return 0;
  if (timeline && timeline.elapsedMs.length > 0) {
    let count = 0;
    for (const ts of timeline.elapsedMs) {
      if (ts <= elapsedMs) count += 1;
      else break;
    }
    return Math.min(targetHp, count);
  }
  // Baseline pacing shadow when the player hasn't recorded a personal best on this boss yet
  const totalMs = Math.max(1000, timeLimitSec * 1000 * 0.9);
  const ratio = Math.min(1, elapsedMs / totalMs);
  return Math.min(targetHp, Math.floor(ratio * targetHp));
}

export function loadYaradorStore(userId: string, nowMs: number = Date.now()): YaradorStore {
  return readRawStore(userId, nowMs);
}

export function getActiveWoundedBoss(userId: string, nowMs: number = Date.now()): WoundedBossState | null {
  return readRawStore(userId, nowMs).wounded;
}

export function getBossStars(userId: string, bossId: number): number {
  return readRawStore(userId).stars[bossId] ?? 0;
}

export function getAllBossStars(userId: string): Record<number, number> {
  return { ...readRawStore(userId).stars };
}

export function getShadowTimeline(userId: string, bossId: number): ShadowTimeline | null {
  return readRawStore(userId).shadows[bossId] ?? null;
}

/** Marks a boss as wounded when timer runs out after dealing real damage. */
export function recordBossDefeat(
  userId: string,
  boss: Boss,
  currentDamageDealt: number,
  originalHp: number,
  nowMs: number = Date.now()
): { wounded: WoundedBossState | null; defeatXp: number } {
  const store = readRawStore(userId, nowMs);
  const clampedDamage = Math.max(0, Math.min(originalHp, currentDamageDealt));
  const remainingHp = Math.max(0, originalHp - clampedDamage);
  const defeatXp = computeDefeatXp(boss.xp, clampedDamage, originalHp, store.defeatXpToday);

  store.defeatXpToday += defeatXp;

  if (clampedDamage <= 0 || remainingHp <= 0) {
    store.wounded = null;
    writeRawStore(userId, store);
    return { wounded: null, defeatXp };
  }

  const restSec = computeRestTimerSec(clampedDamage / originalHp);
  const wounded: WoundedBossState = {
    bossId: boss.id,
    remainingHp,
    originalHp,
    woundedAt: nowMs,
    expiresAt: nowMs + GAME_CONFIG.woundedBossWindowMs,
    restEndsAt: nowMs + restSec * 1000,
    totalRepsDealt: clampedDamage,
    lastDefeatXp: defeatXp
  };
  store.wounded = wounded;
  writeRawStore(userId, store);
  return { wounded, defeatXp };
}

/** Clears wounded state and stores best stars + fastest shadow timeline on a real victory. */
export function recordBossVictory(
  userId: string,
  bossId: number,
  stars: 1 | 2 | 3,
  repTimestampsMs: number[],
  nowMs: number = Date.now()
): YaradorStore {
  const store = readRawStore(userId, nowMs);
  if (store.wounded?.bossId === bossId) {
    store.wounded = null;
  }
  const prevStars = store.stars[bossId] ?? 0;
  if (stars > prevStars) {
    store.stars[bossId] = stars;
  }
  if (repTimestampsMs.length > 0) {
    const finishMs = repTimestampsMs[repTimestampsMs.length - 1];
    const prevShadow = store.shadows[bossId];
    if (!prevShadow || finishMs < prevShadow.bestTimeMs) {
      store.shadows[bossId] = {
        bossId,
        elapsedMs: [...repTimestampsMs],
        bestTimeMs: finishMs,
        updatedAt: nowMs
      };
    }
  }
  writeRawStore(userId, store);
  return store;
}

/** Adds real rep damage to the player's weekly Raid progress (respects 250/day cap). */
export function recordRaidDamage(
  userId: string,
  damage: number,
  nowMs: number = Date.now()
): { accepted: number; raid: WeeklyRaidState; capReached: boolean } {
  const store = readRawStore(userId, nowMs);
  const remaining = Math.max(0, GAME_CONFIG.raidDailyContributionCap - store.raid.playerDailyDamage);
  const accepted = Math.max(0, Math.min(remaining, Math.round(damage)));
  if (accepted > 0) {
    store.raid.playerDailyDamage += accepted;
    store.raid.playerWeeklyDamage += accepted;
    store.raid.totalDamage = Math.min(store.raid.targetHp, store.raid.totalDamage + accepted);
    writeRawStore(userId, store);
  }
  return {
    accepted,
    raid: store.raid,
    capReached: store.raid.playerDailyDamage >= GAME_CONFIG.raidDailyContributionCap
  };
}

export function getTotalBossStars(userId: string): number {
  const stars = readRawStore(userId).stars;
  return Object.values(stars).reduce((acc, n) => acc + (n > 0 ? Math.min(3, n) : 0), 0);
}

export function getWeeklyShieldAvailable(userId: string, nowMs: number = Date.now()): boolean {
  const store = readRawStore(userId, nowMs);
  const week = getWeekKey(nowMs);
  return store.shieldUsedWeek !== week && GAME_CONFIG.weeklyStreakShieldCount > 0;
}

/**
 * Consumes the weekly streak shield when a player returns after exactly 1 missed day.
 * Returns true if the shield was available and consumed (preserving the workout streak).
 */
export function tryConsumeWeeklyShield(userId: string, nowMs: number = Date.now()): boolean {
  const store = readRawStore(userId, nowMs);
  const week = getWeekKey(nowMs);
  if (GAME_CONFIG.weeklyStreakShieldCount <= 0 || store.shieldUsedWeek === week) {
    return false;
  }
  store.shieldUsedWeek = week;
  writeRawStore(userId, store);
  return true;
}

export function getWoundedBossDetails(userId: string, nowMs: number = Date.now()) {
  const w = getActiveWoundedBoss(userId, nowMs);
  if (!w) return null;
  const boss = getBoss(w.bossId);
  if (!boss) return null;
  return {
    ...w,
    boss,
    expiresInSec: Math.max(0, Math.ceil((w.expiresAt - nowMs) / 1000)),
    restInSec: Math.max(0, Math.ceil((w.restEndsAt - nowMs) / 1000))
  };
}

export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
