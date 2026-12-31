import { getLevelInfo } from './levels';
import { GAME_CONFIG } from './lib/gameConfig';

export interface AchievementDef {
  id: keyof typeof GAME_CONFIG.achievements;
  icon: string;
  category: 'pushups' | 'bosses' | 'level' | 'streak';
  title: string;
  description: string;
  requirement: number;
  rewardXp: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_rep',
    icon: 'target',
    category: 'pushups',
    title: 'Birinchi rep',
    description: 'Arenada ilk bor to‘g‘ri push-up bajaring',
    requirement: GAME_CONFIG.achievements.first_rep.requirement,
    rewardXp: GAME_CONFIG.achievements.first_rep.rewardXp
  },
  {
    id: 'first_boss',
    icon: 'swords',
    category: 'bosses',
    title: 'Birinchi boss',
    description: 'Ilk bossni mag‘lub eting',
    requirement: GAME_CONFIG.achievements.first_boss.requirement,
    rewardXp: GAME_CONFIG.achievements.first_boss.rewardXp
  },
  {
    id: 'pushups_100',
    icon: 'flame',
    category: 'pushups',
    title: '100 push-up',
    description: 'Jami 100 ta push-up bajaring',
    requirement: GAME_CONFIG.achievements.pushups_100.requirement,
    rewardXp: GAME_CONFIG.achievements.pushups_100.rewardXp
  },
  {
    id: 'pushups_500',
    icon: 'zap',
    category: 'pushups',
    title: '500 push-up',
    description: 'Jami 500 ta push-up bajaring',
    requirement: GAME_CONFIG.achievements.pushups_500.requirement,
    rewardXp: GAME_CONFIG.achievements.pushups_500.rewardXp
  },
  {
    id: 'pushups_1000',
    icon: 'crown',
    category: 'pushups',
    title: '1000 push-up',
    description: 'Jami 1000 ta push-up — haqiqiy temir iroda',
    requirement: GAME_CONFIG.achievements.pushups_1000.requirement,
    rewardXp: GAME_CONFIG.achievements.pushups_1000.rewardXp
  },
  {
    id: 'level_10',
    icon: 'star',
    category: 'level',
    title: '10-daraja',
    description: '10-darajaga ko‘tariling',
    requirement: GAME_CONFIG.achievements.level_10.requirement,
    rewardXp: GAME_CONFIG.achievements.level_10.rewardXp
  },
  {
    id: 'level_25',
    icon: 'trophy',
    category: 'level',
    title: '25-daraja',
    description: '25-darajaga yeting — Chempion maqomi',
    requirement: GAME_CONFIG.achievements.level_25.requirement,
    rewardXp: GAME_CONFIG.achievements.level_25.rewardXp
  },
  {
    id: 'level_50',
    icon: 'shield',
    category: 'level',
    title: '50-daraja (Afsona)',
    description: '50-darajani zabt eting — Afsona maqomi',
    requirement: GAME_CONFIG.achievements.level_50.requirement,
    rewardXp: GAME_CONFIG.achievements.level_50.rewardXp
  },
  {
    id: 'streak_7',
    icon: 'calendar',
    category: 'streak',
    title: '7 kunlik seriya',
    description: '7 kun ketma-ket mashq qiling',
    requirement: GAME_CONFIG.achievements.streak_7.requirement,
    rewardXp: GAME_CONFIG.achievements.streak_7.rewardXp
  }
];

export interface AchievementProfileMetrics {
  xp: number;
  pushups: number;
  completed: number[];
  streak: number;
  best_streak: number;
}

export function getAchievementProgress(
  def: AchievementDef,
  metrics: AchievementProfileMetrics
): number {
  if (def.category === 'pushups') return Math.max(0, metrics.pushups);
  if (def.category === 'bosses') return Math.max(0, metrics.completed.length);
  if (def.category === 'level') return getLevelInfo(metrics.xp).level;
  return Math.max(0, metrics.best_streak || 0, metrics.streak || 0);
}

/**
 * Single source of truth for unlocked achievements.
 * Strictly requires meeting the real condition so Home & Achievements always match
 * and prematurely-inserted DB rows (e.g. level_10/25/50 at LVL 6) never show as "Unlocked".
 */
export function getVerifiedUnlockedIds(
  metrics: AchievementProfileMetrics,
  serverUnlockedIds: string[] = []
): string[] {
  const serverSet = new Set(serverUnlockedIds);
  return ACHIEVEMENTS.filter((a) => {
    const progress = getAchievementProgress(a, metrics);
    if (progress >= a.requirement) return true;
    // Never treat an achievement as unlocked if requirement is not actually met
    return serverSet.has(a.id) && progress >= a.requirement;
  }).map((a) => a.id);
}

export function getAchievementSummary(
  metrics: AchievementProfileMetrics,
  serverUnlockedIds: string[] = []
): { unlockedIds: string[]; unlockedCount: number; totalCount: number } {
  const unlockedIds = getVerifiedUnlockedIds(metrics, serverUnlockedIds);
  return {
    unlockedIds,
    unlockedCount: unlockedIds.length,
    totalCount: ACHIEVEMENTS.length
  };
}

/** Reports any server/stored achievement IDs that do not meet real requirements and their XP sum. */
export function auditUnearnedAchievements(
  metrics: AchievementProfileMetrics,
  storedUnlockedIds: string[]
): { unearned: AchievementDef[]; totalOverAwardedXp: number } {
  const stored = new Set(storedUnlockedIds);
  const unearned = ACHIEVEMENTS.filter(
    (a) => stored.has(a.id) && getAchievementProgress(a, metrics) < a.requirement
  );
  const totalOverAwardedXp = unearned.reduce((sum, a) => sum + a.rewardXp, 0);
  return { unearned, totalOverAwardedXp };
}
