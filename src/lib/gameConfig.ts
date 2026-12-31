/**
 * Pushup Legends — Yagona Balans Konfiguratsiyasi
 *
 * Barcha XP, vaqt, limit va retention raqamlari shu faylda saqlanadi.
 */
export const GAME_CONFIG = {
  // Core rep & progression balance
  xpPerRep: 5,
  battlePassXpPerRep: 12,
  battlePassXpPerBossWin: 50,
  dailyXpCap: 3000,
  maxRepsPerMinute: 60,
  minRepIntervalMs: 500,
  welcomeBonusYadro: 25,

  // Battle Pass
  battlePassPremiumCost: 500,
  battlePassTotalLevels: 500,
  battlePassPageSize: 100,

  // Wounded Boss & Revenge Loop (Stage 5)
  woundedBossWindowMs: 20 * 60 * 1000, // 20 minutes
  revengeMinTimeSec: 30,
  revengeRestMinSec: 60,
  revengeRestMaxSec: 90,
  defeatXpMultiplier: 0.5,
  defeatXpDailyCap: 400,

  // Combo & Perfect Rep (Stage 5)
  comboDecayMs: 4200,
  perfectRepDamage: 2,
  perfectElbowDownMaxDeg: 90,
  perfectElbowUpMinDeg: 160,
  star2RemainingTimeRatio: 0.25,
  star3PerfectRepRatio: 0.8,

  // Weekly Raid & Streak Shield (Stage 5)
  raidDailyContributionCap: 250,
  weeklyStreakShieldCount: 1,

  // Achievements (single source of truth)
  achievements: {
    first_rep: { requirement: 1, rewardXp: 25 },
    first_boss: { requirement: 1, rewardXp: 100 },
    pushups_100: { requirement: 100, rewardXp: 150 },
    pushups_500: { requirement: 500, rewardXp: 350 },
    pushups_1000: { requirement: 1000, rewardXp: 750 },
    level_10: { requirement: 10, rewardXp: 200 },
    level_25: { requirement: 25, rewardXp: 500 },
    level_50: { requirement: 50, rewardXp: 1500 },
    streak_7: { requirement: 7, rewardXp: 250 }
  }
} as const;

export const ACHIEVEMENT_TOTAL_COUNT = Object.keys(GAME_CONFIG.achievements).length;
