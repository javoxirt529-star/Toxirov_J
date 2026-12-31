import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOSSES,
  MAX_LEVEL,
  REALMS,
  WELCOME_BONUS_YADRO,
  getBattlePassXpForLevel,
  getBoss,
  getBossesInRealm,
  getDailyRewardForDay,
  getLevelInfo,
  getRank,
  getRankProgress,
  isBossUnlocked,
  isRealmUnlocked,
  totalXpForLevel,
  xpToNext
} from '../levels.ts';
import {
  STREAK_FRAMES,
  buildHeatmap90Days,
  decodeLinkChallenge,
  encodeLinkChallenge,
  getSurvivalWave,
  getUnlockedStreakFrame,
  getWeekendBonusBossStatus
} from './viralFeatures.ts';
import { FULL_SKIN_CATALOG } from './skinCatalog.ts';
import {
  DEFAULT_GLOBAL_SALE,
  applySalePrice,
  getEffectiveDiscountPercent,
  isSaleActive
} from './saleConfig.ts';
import {
  CENTRAL_ASIA_COUNTRIES,
  formatPlayerLocation,
  getCitiesForCountry
} from './centralAsia.ts';
import {
  MAX_CLAN_MEMBERS,
  MIN_CLAN_MEMBERS,
  canJoinClan,
  isClanActive,
  isClanFull,
  validateClanName
} from './clans.ts';
import {
  applyBucketDelta,
  computeBucketSpendPlan,
  computeReconciliation,
  computeSpendableTotal
} from './economy.ts';
import {
  DEFAULT_SHOP_PRODUCTS,
  DEFAULT_YADRO_PACKAGES,
  SHOP_CATEGORIES,
  canTransitionOrderStatus,
  computeDiscountedMinor,
  formatMinorMoney,
  getPackagePriceMinor,
  isProductAvailable,
  totalPackageYadro
} from './payments.ts';
import {
  DEFAULT_DROP_CONFIGS,
  DROP_RARITY_ORDER,
  computeRarityOdds,
  pickDropReward
} from './drops.ts';
import {
  normalizeBattlePassRewards,
  normalizeDailyLoginStatus,
  normalizeDuelState
} from './gameSync.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';
import {
  DEFAULT_PUSHUP_CONFIG,
  createPushupState,
  processPushupFrame,
  type PosePoint
} from './pushupCounter.ts';
import {
  AVATARS,
  CORE_AVATARS,
  PRO_AVATARS,
  getAvatarById,
  getDuelTierForLevel,
  isAvatarUnlocked,
  pickDemoGlobalOpponent
} from './avatars.ts';
import {
  auditUnearnedAchievements,
  getAchievementSummary
} from '../achievements.ts';
import {
  computeBossStars,
  computeDefeatXp,
  computeRestTimerSec,
  computeRevengeTimeLimit,
  getRepDamage,
  getShadowRepsAt,
  getTotalBossStars,
  getWeeklyShieldAvailable,
  isPerfectRepForm,
  recordBossVictory,
  tryConsumeWeeklyShield
} from './yaradorBoss.ts';
import { GAME_CONFIG } from './gameConfig.ts';

describe('Pushup Legends level math', () => {
  it('computes progressive XP thresholds monotonically', () => {
    assert.equal(xpToNext(1), 100);
    assert.equal(xpToNext(2), 150);
    assert.equal(totalXpForLevel(1), 0);
    assert.equal(totalXpForLevel(2), 100);
    assert.equal(totalXpForLevel(3), 250);
    assert.ok(totalXpForLevel(10) > totalXpForLevel(5));
  });

  it('caps level info at MAX_LEVEL and handles negative XP safely', () => {
    const neg = getLevelInfo(-50);
    assert.equal(neg.level, 1);
    assert.equal(neg.current, 0);

    const maxed = getLevelInfo(totalXpForLevel(MAX_LEVEL) + 9999);
    assert.equal(maxed.level, MAX_LEVEL);
    assert.equal(maxed.maxed, true);
    assert.equal(maxed.progress, 100);
  });

  it('maps ranks and Roman tiers correctly', () => {
    assert.equal(getRank(1).tier, 'I');
    assert.equal(getRank(12).tier, 'III');
    assert.equal(getRank(50).tier, 'XI');
    assert.equal(getRank(100).tier, 'S++');
    assert.equal(MAX_LEVEL, 100);
  });

  it('exposes 10 realms of 10 bosses each and keeps shadow artwork strictly unique to Boss #1', () => {
    assert.equal(REALMS.length, 10);
    assert.equal(BOSSES.length, 100);
    const shadowBosses = BOSSES.filter((b) => b.artKey === 'shadow');
    assert.equal(shadowBosses.length, 1, 'Shadow dark warrior artwork must appear only once');
    assert.equal(shadowBosses[0]?.id, 1, 'Shadow dark warrior artwork must belong to Boss #1');
    for (const realm of REALMS) {
      const list = getBossesInRealm(realm.id);
      assert.equal(list.length, 10, `Realm ${realm.id} must have 10 bosses`);
      const artKeys = new Set(list.map((b) => b.artKey));
      const expectedUnique = realm.id === 1 ? 10 : 9;
      assert.equal(
        artKeys.size,
        expectedUnique,
        `Realm ${realm.id} must have ${expectedUnique} unique boss portraits`
      );
    }
    const first = getBoss(1);
    const second = getBoss(13);
    const finalBoss = getBoss(100);
    assert.ok(first && second && finalBoss);
    assert.equal(isBossUnlocked(first, 1, []), true);
    assert.equal(isBossUnlocked(second, 1, []), false);
    assert.equal(isBossUnlocked(second, 1, [1]), true);
    assert.equal(isRealmUnlocked(REALMS[1], 5, []), false);
    assert.equal(isRealmUnlocked(REALMS[1], 5, [18]), true);
    assert.equal(isRealmUnlocked(REALMS[1], 8, []), true);
    assert.equal(isRealmUnlocked(REALMS[3], 20, []), false);
    assert.equal(isRealmUnlocked(REALMS[3], 25, []), true);
    assert.equal(isRealmUnlocked(REALMS[4], 30, []), false);
    assert.equal(isRealmUnlocked(REALMS[4], 35, []), true);
    assert.equal(isRealmUnlocked(REALMS[9], 90, []), false);
    assert.equal(isRealmUnlocked(REALMS[9], 92, []), true);
    assert.equal(isBossUnlocked(finalBoss, 99, []), false);
    assert.equal(isBossUnlocked(finalBoss, 100, []), true);
    assert.equal(WELCOME_BONUS_YADRO, 25);
  });

  it('computes 365-day daily reward milestones and BP XP curve', () => {
    const d1 = getDailyRewardForDay(1);
    assert.equal(d1.isMilestone, false);
    assert.ok(d1.amount >= 2 && d1.amount <= 5);

    const d7 = getDailyRewardForDay(7);
    assert.equal(d7.isMilestone, true);
    assert.equal(d7.amount, 25);

    const d365 = getDailyRewardForDay(365);
    assert.equal(d365.isMilestone, true);
    assert.equal(d365.amount, 1500);

    assert.equal(getBattlePassXpForLevel(1), 100);
    assert.equal(getBattlePassXpForLevel(12), 1200);
  });

  it('contains exactly 100 unique skins in the expanded catalog', () => {
    assert.equal(FULL_SKIN_CATALOG.length, 100);
    const uniqueIds = new Set(FULL_SKIN_CATALOG.map((s) => s.id));
    assert.equal(uniqueIds.size, 100);
  });
});

describe('Pushup Legends core economy buckets', () => {
  it('spends in deterministic order bonus -> earned -> refundable -> purchased and ignores locked', () => {
    const w = {
      earned_balance: 80,
      purchased_balance: 100,
      bonus_balance: 50,
      locked_balance: 999,
      refundable_balance: 20
    };
    assert.equal(computeSpendableTotal(w), 250);
    const plan = computeBucketSpendPlan(w, 160);
    assert.deepEqual(plan, {
      bonus: 50,
      earned: 80,
      refundable: 20,
      purchased: 10,
      total: 160
    });
    assert.equal(computeBucketSpendPlan(w, 251), null);
  });

  it('routes welcome bonus to bonus bucket and reconciles cleanly', () => {
    const empty = {
      earned_balance: 0,
      purchased_balance: 0,
      bonus_balance: 0,
      locked_balance: 0,
      refundable_balance: 0
    };
    const afterWelcome = applyBucketDelta(empty, 100, 'welcome_bonus');
    assert.equal(afterWelcome.bucket, 'bonus');
    assert.equal(afterWelcome.next.bonus_balance, 100);

    const afterBoss = applyBucketDelta(afterWelcome.next, 40, 'boss_win');
    assert.equal(afterBoss.bucket, 'earned');
    assert.equal(afterBoss.next.earned_balance, 40);

    const afterShop = applyBucketDelta(afterBoss.next, -120, 'shop');
    assert.equal(afterShop.next.bonus_balance, 0);
    assert.equal(afterShop.next.earned_balance, 20);

    const rec = computeReconciliation([{ ...afterShop.next, balance: 20 }], 20);
    assert.equal(rec.healthy, true);
    assert.equal(rec.bucketSumMismatch, 0);
    assert.equal(rec.walletLedgerDrift, 0);
  });
});

describe('Pushup Legends payment ledger helpers', () => {
  it('formats UZS, USD, and EUR minor units accurately without float drift', () => {
    assert.equal(formatMinorMoney(1200000, 'UZS'), '12 000 UZS');
    assert.equal(formatMinorMoney(449, 'USD'), '$4.49');
    assert.equal(formatMinorMoney(-2099, 'EUR'), '-€20.99');
  });

  it('computes package totals and enforces strict order status transitions', () => {
    const starter = DEFAULT_YADRO_PACKAGES[0];
    const legend = DEFAULT_YADRO_PACKAGES[3];
    assert.equal(getPackagePriceMinor(starter, 'UZS'), 1200000);
    assert.equal(totalPackageYadro(legend), 3600);

    assert.equal(canTransitionOrderStatus('pending', 'paid'), true);
    assert.equal(canTransitionOrderStatus('pending', 'failed'), true);
    assert.equal(canTransitionOrderStatus('paid', 'refunded'), true);
    assert.equal(canTransitionOrderStatus('paid', 'paid'), false);
    assert.equal(canTransitionOrderStatus('refunded', 'paid'), false);
    assert.equal(canTransitionOrderStatus('failed', 'paid'), false);
  });
});

describe('Pushup Legends phase26 backend sync adapters', () => {
  it('normalizes both flat phase26 and nested phase10 duel responses and maps live -> active', () => {
    const flat = normalizeDuelState({
      id: 'd1',
      code: 'ABC123',
      status: 'live',
      target_reps: 30,
      stake: 50,
      host_id: 'u1',
      guest_id: 'u2',
      host_reps: 12,
      guest_reps: 10,
      host_name: 'Ali',
      guest_name: 'Vali',
      winner_id: null
    });
    assert.equal(flat?.status, 'active');
    assert.equal(flat?.stake, 50);
    assert.equal(flat?.host_reps, 12);

    const nested = normalizeDuelState({
      duel: { id: 'd2', code: 'XYZ789', status: 'countdown', target_reps: 20, created_by: 'h1', winner_id: null },
      remaining: 55,
      players: [
        { user_id: 'h1', username: 'host_u', reps: 5 },
        { user_id: 'g1', username: 'guest_u', reps: 4 }
      ]
    });
    assert.equal(nested?.status, 'active');
    assert.equal(nested?.host_id, 'h1');
    assert.equal(nested?.guest_id, 'g1');
    assert.equal(nested?.guest_name, 'guest_u');
  });

  it('normalizes phase20 battle_pass_rewards rows including dual milestone levels', () => {
    const rows = normalizeBattlePassRewards([
      { level: 1, rarity: 'Oddiy', type: 'currency', amount: 10, item_id: null, is_milestone: false },
      { level: 10, rarity: 'Oddiy', type: 'currency', amount: 10, item_id: null, is_milestone: false },
      { level: 10, rarity: 'Noyob', type: 'currency', amount: 50, item_id: null, is_milestone: true },
      { level: 500, rarity: 'mythic', type: 'item', amount: 0, item_id: 12, is_milestone: true }
    ]);
    assert.equal(rows.length, 3);
    assert.equal(rows[0].free_currency, 10);
    assert.equal(rows[0].reward_tier, 'common');
    assert.equal(rows[1].is_milestone, true);
    assert.equal(rows[1].free_currency, 10);
    assert.equal(rows[1].premium_currency, 50);
    assert.equal(rows[1].reward_tier, 'rare');
    assert.equal(rows[2].premium_item_id, 12);
    assert.equal(rows[2].reward_tier, 'mythic');
  });

  it('normalizes get_daily_login_status with both explicit and nested milestones', () => {
    const s1 = normalizeDailyLoginStatus({
      streak_day: 6,
      claimed_today: false,
      claimed_milestones: [7]
    });
    assert.equal(s1.streakDay, 6);
    assert.equal(s1.canClaim, true);
    assert.deepEqual(s1.claimedMilestones, [7]);

    const s2 = normalizeDailyLoginStatus({
      streak_day: 14,
      claimed_today: true,
      milestones: [
        { day: 7, claimed: true },
        { day: 14, claimed: true },
        { day: 30, claimed: false }
      ]
    });
    assert.equal(s2.canClaim, false);
    assert.deepEqual(s2.claimedMilestones, [7, 14]);
  });
});

describe('Pushup Legends i18n completeness', () => {
  it('maintains 100% key parity and non-empty strings across uz, ru, and en', () => {
    const uzKeys = Object.keys(TRANSLATIONS.uz).sort();
    const ruKeys = Object.keys(TRANSLATIONS.ru).sort();
    const enKeys = Object.keys(TRANSLATIONS.en).sort();

    assert.deepEqual(ruKeys, uzKeys);
    assert.deepEqual(enKeys, uzKeys);

    for (const key of uzKeys) {
      assert.ok(TRANSLATIONS.uz[key].trim().length > 0, `Empty uz key: ${key}`);
      assert.ok(TRANSLATIONS.ru[key].trim().length > 0, `Empty ru key: ${key}`);
      assert.ok(TRANSLATIONS.en[key].trim().length > 0, `Empty en key: ${key}`);
    }
  });
});

describe('Pushup Legends Phase 27 shop & rarity drop system', () => {
  it('covers all 7 shop categories and computes exact integer discounts without float drift', () => {
    const present = new Set(DEFAULT_SHOP_PRODUCTS.map((p) => p.category));
    for (const cat of SHOP_CATEGORIES) {
      assert.ok(present.has(cat), `Missing shop category: ${cat}`);
    }
    assert.equal(computeDiscountedMinor(1000000, 0), 1000000);
    assert.equal(computeDiscountedMinor(1000000, 15), 850000);
    assert.equal(computeDiscountedMinor(999, 10), 899);
    assert.equal(computeDiscountedMinor(0, 50), 0);

    const expired = { ...DEFAULT_SHOP_PRODUCTS[0], available_until: new Date(Date.now() - 1000).toISOString() };
    const future = { ...DEFAULT_SHOP_PRODUCTS[0], available_from: new Date(Date.now() + 60000).toISOString() };
    assert.equal(isProductAvailable(DEFAULT_SHOP_PRODUCTS[0]), true);
    assert.equal(isProductAvailable(expired), false);
    assert.equal(isProductAvailable(future), false);
  });

  it('computes transparent rarity odds summing accurately to ~100% and handles empty tiers', () => {
    for (const chest of DEFAULT_DROP_CONFIGS) {
      const odds = computeRarityOdds(chest.rarity_weights, chest.rewards);
      const sum = DROP_RARITY_ORDER.reduce((acc, tier) => acc + odds[tier], 0);
      assert.ok(Math.abs(sum - 100) < 0.05, `${chest.id} odds sum should be ~100%, got ${sum}`);
    }

    const partialOdds = computeRarityOdds({ D: 50, C: 50, B: 0, A: 0, S: 0, SS: 0 }, [
      { id: 1, drop_id: 'x', rarity: 'D', reward_type: 'coins', name: 'C', description: '', amount: 10, weight: 1, is_limited: false, active: true }
    ]);
    assert.equal(partialOdds.D, 100);
    assert.equal(partialOdds.C, 0);
  });

  it('picks deterministic rewards across D..SS tiers cleanly', () => {
    const elite = DEFAULT_DROP_CONFIGS[1];
    const lowPick = pickDropReward(elite, 0.01, 0.01);
    const highPick = pickDropReward(elite, 0.995, 0.5);
    assert.equal(lowPick?.rarity, 'D');
    assert.equal(highPick?.rarity, 'SS');
  });
});

function makePushupPose(elbowDeg: number, shoulderY: number): PosePoint[] {
  // Build a horizontal plank pose (left/right symmetric) with exact shoulder-elbow-wrist angle
  const lm: PosePoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.95 }));
  const rad = (elbowDeg * Math.PI) / 180;
  const upperLen = 0.16;
  const foreLen = 0.16;
  // Shoulder -> Elbow points straight down-left at -135 deg? Even simpler:
  // Put elbow at (0.3, shoulderY + upperLen), shoulder directly above elbow (angle 90 deg at elbow),
  // and wrist offset by `elbowDeg` from shoulder vector.
  const sx = 0.35;
  const sy = shoulderY;
  const ex = 0.35;
  const ey = sy + upperLen;
  // Vector from elbow to shoulder is (0, -1). Rotate by elbowDeg to get elbow->wrist.
  const wx = ex + Math.sin(rad) * foreLen;
  const wy = ey - Math.cos(rad) * foreLen;

  // Shoulders (11, 12)
  lm[11] = { x: sx, y: sy, visibility: 0.95 };
  lm[12] = { x: sx, y: sy, visibility: 0.95 };
  // Elbows (13, 14)
  lm[13] = { x: ex, y: ey, visibility: 0.95 };
  lm[14] = { x: ex, y: ey, visibility: 0.95 };
  // Wrists (15, 16)
  lm[15] = { x: wx, y: wy, visibility: 0.95 };
  lm[16] = { x: wx, y: wy, visibility: 0.95 };
  // Hips (23, 24) horizontally aligned with shoulder
  lm[23] = { x: 0.62, y: sy + 0.02, visibility: 0.95 };
  lm[24] = { x: 0.62, y: sy + 0.02, visibility: 0.95 };
  // Ankles (27, 28) straight body line
  lm[27] = { x: 0.88, y: sy + 0.04, visibility: 0.95 };
  lm[28] = { x: 0.88, y: sy + 0.04, visibility: 0.95 };
  return lm;
}

describe('Pushup Legends AI pushup counter', () => {
  it('counts a valid full rep after 2-frame dwell at bottom and top with >= minRepMs', () => {
    const state = createPushupState();
    let t = 1000;
    const step = (deg: number, sy: number, dt = 60) => {
      t += dt;
      return processPushupFrame(state, makePushupPose(deg, sy), t);
    };

    // Establish top baseline
    step(168, 0.42);
    step(168, 0.42);
    assert.equal(state.phase, 'up');

    // Go down (EMA smoothing + jump clamp takes a few frames)
    let enteredDown = false;
    for (let i = 0; i < 10; i++) {
      const res = step(82, 0.56);
      if (res.phase === 'down') enteredDown = true;
    }
    assert.equal(enteredDown, true);
    assert.equal(state.repCount, 0);

    // Come back up after enough elapsed time
    let counted = 0;
    for (let i = 0; i < 12; i++) {
      const res = step(170, 0.42);
      if (res.repCounted) counted += 1;
    }
    assert.equal(counted, 1);
    assert.equal(state.repCount, 1);
  });

  it('rejects shallow reps that do not reach downAngle', () => {
    const state = createPushupState();
    let t = 1000;
    for (let i = 0; i < 8; i++) {
      processPushupFrame(state, makePushupPose(168, 0.42), (t += 60));
    }
    for (let i = 0; i < 12; i++) {
      processPushupFrame(state, makePushupPose(125, 0.46), (t += 60));
    }
    assert.equal(state.phase, 'up');
    for (let i = 0; i < 12; i++) {
      processPushupFrame(state, makePushupPose(170, 0.42), (t += 60));
    }
    assert.equal(state.repCount, 0);
  });

  it('rejects a single noisy dip spike via 2-frame dwell confirmation', () => {
    const state = createPushupState();
    let t = 1000;
    // Set smoothed angle just above threshold so a single 1-frame dip could otherwise flip it
    processPushupFrame(state, makePushupPose(110, 0.42), t);
    assert.equal(state.phase, 'up');
    // Single frame well below downAngle + deep enough
    processPushupFrame(state, makePushupPose(75, 0.55), (t += 60));
    assert.equal(state.phase, 'up');
    assert.equal(state.downFrames, 1);
    // Immediately recover upward
    processPushupFrame(state, makePushupPose(165, 0.42), (t += 60));
    assert.equal(state.phase, 'up');
    assert.equal(state.downFrames, 0);
    assert.equal(state.repCount, 0);
  });

  it('prevents double-counting rapid bounces faster than minRepMs', () => {
    const state = createPushupState();
    state.lastRepAt = 1000;
    state.phase = 'down';
    state.smoothedAngle = 160;
    state.downEnteredAt = 1050;
    state.upFrames = 1;
    state.lastSeenAt = 1100;

    // Only 200ms after lastRepAt (< 580ms)
    const res = processPushupFrame(state, makePushupPose(170, 0.42), 1000 + DEFAULT_PUSHUP_CONFIG.minRepMs - 200);
    assert.equal(res.repCounted, false);
    assert.equal(state.repCount, 0);
    assert.equal(state.phase, 'up');
  });

  it('resets tracking safely when pose is lost beyond poseLostResetMs', () => {
    const state = createPushupState();
    processPushupFrame(state, makePushupPose(168, 0.42), 1000);
    state.phase = 'down';
    state.downEnteredAt = 1100;
    state.lastSeenAt = 1100;

    const lost = processPushupFrame(
      state,
      undefined,
      1100 + DEFAULT_PUSHUP_CONFIG.poseLostResetMs + 100
    );
    assert.equal(lost.repCounted, false);
    assert.equal(state.phase, 'up');
    assert.equal(state.smoothedAngle, null);
    assert.equal(state.upShoulderY, null);
    assert.equal(state.downEnteredAt, null);
  });

  it('rejects bending elbows without real vertical shoulder descent', () => {
    const state = createPushupState();
    let t = 1000;
    for (let i = 0; i < 6; i++) {
      processPushupFrame(state, makePushupPose(168, 0.42), (t += 60));
    }
    assert.equal(state.phase, 'up');

    // Bend elbows deeply to 82 deg while keeping shoulderY fixed at 0.42 (no real push-up descent)
    for (let i = 0; i < 12; i++) {
      processPushupFrame(state, makePushupPose(82, 0.42), (t += 60));
    }
    assert.equal(state.phase, 'up');

    for (let i = 0; i < 12; i++) {
      processPushupFrame(state, makePushupPose(170, 0.42), (t += 60));
    }
    assert.equal(state.repCount, 0);
  });

  it('rejects ultra-fast bottom bounces shorter than minDownHoldMs', () => {
    const state = createPushupState();
    state.lastRepAt = 0;
    state.phase = 'down';
    state.smoothedAngle = 160;
    state.upShoulderY = 0.42;
    state.downEnteredAt = 2000;
    state.upFrames = 1;
    state.lastSeenAt = 2040;

    // Only 60ms spent in down phase (< 110ms minDownHoldMs)
    const res = processPushupFrame(state, makePushupPose(170, 0.42), 2000 + DEFAULT_PUSHUP_CONFIG.minDownHoldMs - 50);
    assert.equal(res.repCounted, false);
    assert.equal(state.repCount, 0);
    assert.equal(state.phase, 'up');
  });
});

describe('Pushup Legends anime avatars & fair duel tiers', () => {
  it('provides 16 unique avatars with starter LVL 1 unlocks and Legends Pro progression', () => {
    assert.equal(AVATARS.length, 16);
    assert.equal(CORE_AVATARS.length, 8);
    assert.equal(PRO_AVATARS.length, 8);
    assert.equal(new Set(AVATARS.map((a) => a.id)).size, 16);

    const starterUnlocked = CORE_AVATARS.filter((a) => isAvatarUnlocked(a, 1));
    assert.equal(starterUnlocked.length, 4);
    assert.equal(isAvatarUnlocked(PRO_AVATARS[0], 1, false), false);
    assert.equal(isAvatarUnlocked(PRO_AVATARS[0], 15, false), true);
    assert.equal(isAvatarUnlocked(PRO_AVATARS[0], 1, true), true);
    assert.equal(getAvatarById('unknown').id, 'cinder');
  });

  it('scales duel rep and stake options fairly to player level', () => {
    const rookie = getDuelTierForLevel(1);
    const fighter = getDuelTierForLevel(10);
    const veteran = getDuelTierForLevel(25);
    const legend = getDuelTierForLevel(60);

    assert.equal(rookie.id, 'rookie');
    assert.equal(fighter.id, 'fighter');
    assert.equal(veteran.id, 'veteran');
    assert.equal(legend.id, 'legend');
    assert.ok(rookie.defaultReps < veteran.defaultReps);
    assert.ok(rookie.defaultStake < legend.defaultStake);

    const opp = pickDemoGlobalOpponent(12, 0.5);
    assert.ok(opp.level >= 1 && opp.level <= 100);
    assert.ok(Math.abs(opp.level - 12) <= 3);
  });
});

describe('Pushup Legends Stage 2 achievements integrity', () => {
  it('blocks premature level_10/25/50 unlocks at level 6 and audits 2200 over-awarded XP', () => {
    const level6Xp = totalXpForLevel(6);
    const metrics = {
      xp: level6Xp,
      pushups: 40,
      completed: [1],
      streak: 3,
      best_streak: 3
    };
    const storedWithBug = ['first_rep', 'first_boss', 'level_10', 'level_25', 'level_50'];
    const summary = getAchievementSummary(metrics, storedWithBug);
    assert.deepEqual(summary.unlockedIds, ['first_rep', 'first_boss']);
    assert.equal(summary.unlockedCount, 2);
    assert.equal(summary.totalCount, 9);

    const audit = auditUnearnedAchievements(metrics, storedWithBug);
    assert.deepEqual(
      audit.unearned.map((a) => a.id),
      ['level_10', 'level_25', 'level_50']
    );
    assert.equal(audit.totalOverAwardedXp, 2200);
  });
});

describe('Pushup Legends Stage 4 Yarador Boss core loop', () => {
  it('enforces clean-form crit angle thresholds and 2x damage', () => {
    assert.equal(isPerfectRepForm(90, 160), true);
    assert.equal(isPerfectRepForm(82, 172), true);
    assert.equal(isPerfectRepForm(95, 160), false);
    assert.equal(isPerfectRepForm(85, 155), false);
    assert.equal(getRepDamage(true), 2);
    assert.equal(getRepDamage(false), 1);
  });

  it('bounds rest timer (60-90s), revenge timer (>=30s), and defeat XP cap (400/day)', () => {
    assert.equal(computeRestTimerSec(0), 60);
    assert.equal(computeRestTimerSec(1), 90);
    assert.ok(computeRestTimerSec(0.5) >= 60 && computeRestTimerSec(0.5) <= 90);

    assert.equal(computeRevengeTimeLimit(120, 5, 100), 30);
    assert.equal(computeRevengeTimeLimit(120, 50, 100), 60);

    assert.equal(computeDefeatXp(200, 0, 20, 0), 0);
    assert.equal(computeDefeatXp(200, 10, 20, 0), 50);
    assert.equal(computeDefeatXp(2000, 20, 20, 350), 50);
    assert.equal(computeDefeatXp(2000, 20, 20, GAME_CONFIG.defeatXpDailyCap), 0);
  });

  it('awards 1, 2, or 3 stars and computes shadow pace accurately', () => {
    assert.equal(computeBossStars(10, 100, 10, 10).stars, 1);
    assert.equal(computeBossStars(30, 100, 5, 10).stars, 2);
    assert.equal(computeBossStars(30, 100, 8, 10).stars, 3);

    const timeline = { bossId: 1, elapsedMs: [1000, 2500, 4000, 6000], bestTimeMs: 6000, updatedAt: 1 };
    assert.equal(getShadowRepsAt(timeline, 500, 10, 60), 0);
    assert.equal(getShadowRepsAt(timeline, 2500, 10, 60), 2);
    assert.equal(getShadowRepsAt(timeline, 6000, 10, 60), 4);
    assert.ok(getShadowRepsAt(null, 27000, 10, 60) >= 5);
    assert.equal(GAME_CONFIG.raidDailyContributionCap, 250);
  });

  it('consumes the weekly streak shield once per week and totals boss stars accurately', () => {
    const map = new Map<string, string>();
    const prev = (globalThis as { localStorage?: Storage }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => { map.set(k, v); },
        removeItem: (k: string) => { map.delete(k); },
        clear: () => { map.clear(); },
        key: (i: number) => Array.from(map.keys())[i] ?? null,
        get length() { return map.size; }
      }
    });
    try {
      const uid = 'test_shield_user';
      const now = Date.UTC(2026, 11, 28, 12, 0, 0);
      assert.equal(getWeeklyShieldAvailable(uid, now), true);
      assert.equal(tryConsumeWeeklyShield(uid, now), true);
      assert.equal(getWeeklyShieldAvailable(uid, now), false);
      assert.equal(tryConsumeWeeklyShield(uid, now), false);
      // Next week resets shield automatically
      assert.equal(getWeeklyShieldAvailable(uid, now + 8 * 86400000), true);

      recordBossVictory(uid, 1, 3, [1000, 2000], now);
      recordBossVictory(uid, 2, 2, [1000, 2200], now);
      recordBossVictory(uid, 1, 1, [1000, 3000], now); // must keep best (3)
      assert.equal(getTotalBossStars(uid), 5);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: prev });
    }
  });
});

describe('Pushup Legends Stage 6 features (sale, Central Asia, clans)', () => {
  it('computes global sale pricing, scope toggles, expiration, and 90% cap accurately', () => {
    const now = Date.UTC(2027, 0, 1, 10, 0, 0);
    const nySale = {
      ...DEFAULT_GLOBAL_SALE,
      enabled: true,
      title: 'Yangi Yil aksiyasi',
      percent: 50,
      endsAt: new Date(now + 86400000).toISOString(),
      applyToSkins: true,
      applyToDrops: true,
      applyToProducts: false
    };

    assert.equal(isSaleActive(nySale, now), true);
    assert.equal(isSaleActive(nySale, now + 90000000), false);
    assert.equal(applySalePrice(200, 'skins', nySale, now), 100);
    assert.equal(applySalePrice(150, 'drops', nySale, now), 75);
    assert.equal(applySalePrice(500, 'products', nySale, now), 500);
    assert.equal(getEffectiveDiscountPercent(20, 'skins', nySale, now), 50);
    assert.equal(getEffectiveDiscountPercent(20, 'products', nySale, now), 20);
    assert.equal(applySalePrice(1, 'skins', { ...nySale, percent: 90 }, now), 1);
  });

  it('covers all 6 Central Asian countries with localized names and major cities', () => {
    const codes = CENTRAL_ASIA_COUNTRIES.map((c) => c.code);
    assert.deepEqual(codes, ['UZ', 'KZ', 'KG', 'TJ', 'TM', 'AF']);
    for (const c of CENTRAL_ASIA_COUNTRIES) {
      assert.ok(c.names.uz && c.names.ru && c.names.en);
      assert.ok(getCitiesForCountry(c.code).length >= 10);
    }
    assert.ok(formatPlayerLocation('UZ', 'Toshkent', 'uz').includes('Toshkent'));
    assert.ok(formatPlayerLocation('KZ', 'Almati', 'ru').includes('Казахстан'));
  });

  it('enforces clan member limits (min 2 active, max 10 full) and clan name validation', () => {
    assert.equal(MIN_CLAN_MEMBERS, 2);
    assert.equal(MAX_CLAN_MEMBERS, 10);
    assert.equal(validateClanName('ab').ok, false);
    assert.equal(validateClanName('Temir Qo‘llar').ok, true);

    const makeMember = (i: number) => ({
      userId: `u_${i}`,
      fullName: `Player ${i}`,
      username: `p${i}`,
      role: i === 0 ? ('leader' as const) : ('member' as const),
      xp: 100,
      totalPushups: 10,
      level: 1,
      joinedAt: '2026-12-29T00:00:00Z'
    });

    assert.equal(isClanActive({ members: [makeMember(0)] }), false);
    assert.equal(isClanActive({ members: [makeMember(0), makeMember(1)] }), true);
    assert.equal(isClanFull({ members: Array.from({ length: 9 }, (_, i) => makeMember(i)) }), false);
    assert.equal(isClanFull({ members: Array.from({ length: 10 }, (_, i) => makeMember(i)) }), true);
    assert.equal(canJoinClan({ members: Array.from({ length: 10 }, (_, i) => makeMember(i)) }, 'new').reason, 'FULL');
    assert.equal(canJoinClan({ members: [makeMember(0)] }, 'u_0').reason, 'ALREADY_MEMBER');
    assert.equal(canJoinClan({ members: [makeMember(0)] }, 'u_9').ok, true);
  });
});

describe('Pushup Legends 10 viral features (pure engines)', () => {
  it('computes accurate RankProgress for home & profile rank showcases', () => {
    const rp = getRankProgress(22);
    assert.equal(rp.current.tier, 'V');
    assert.equal(rp.next?.tier, 'VI');
    assert.equal(rp.levelsToNext, 3);
    assert.ok(rp.progressPct > 0 && rp.progressPct < 100);

    const maxRp = getRankProgress(100);
    assert.equal(maxRp.current.tier, 'S++');
    assert.equal(maxRp.next, null);
    assert.equal(maxRp.progressPct, 100);
  });

  it('unlocks Iron Body streak frames at 7, 14, 30, 60, and 100 days', () => {
    assert.deepEqual(
      STREAK_FRAMES.map((f) => f.days),
      [7, 14, 30, 60, 100]
    );
    assert.equal(getUnlockedStreakFrame(6), null);
    assert.equal(getUnlockedStreakFrame(7)?.id, 'bronze_spark');
    assert.equal(getUnlockedStreakFrame(35)?.id, 'ember_lord');
    assert.equal(getUnlockedStreakFrame(100)?.id, 'iron_body_legend');
  });

  it('round-trips Link Challenge URL tokens safely and rejects tampered inputs', () => {
    const token = encodeLinkChallenge({
      creator: 'javoxir',
      reps: 35,
      timeSec: 60,
      createdAt: 1700000000000
    });
    const decoded = decodeLinkChallenge(token);
    assert.ok(decoded);
    assert.equal(decoded?.creator, 'javoxir');
    assert.equal(decoded?.reps, 35);
    assert.equal(decoded?.timeSec, 60);
    assert.equal(decodeLinkChallenge('invalid%%%payload'), null);
  });

  it('scales Survival Waves and activates Weekend 2x boss strictly on Fri/Sat 19:00-21:00', () => {
    const w1 = getSurvivalWave(1);
    const w5 = getSurvivalWave(5);
    assert.ok(w5.hp > w1.hp);
    assert.ok(w5.yadroReward >= w1.yadroReward);

    // Friday 2027-01-01 19:30 local time -> active 2x bonus boss!
    const friLive = new Date(2027, 0, 1, 19, 30, 0).getTime();
    assert.equal(getWeekendBonusBossStatus(friLive).active, true);
    assert.equal(getWeekendBonusBossStatus(friLive).bonusMultiplier, 2);

    // Wednesday 2026-12-30 12:00 local time -> inactive countdown
    const wedIdle = new Date(2026, 11, 30, 12, 0, 0).getTime();
    const idleStatus = getWeekendBonusBossStatus(wedIdle);
    assert.equal(idleStatus.active, false);
    assert.ok(idleStatus.startsInSec > 0);
  });

  it('builds a 90-day activity heatmap with intensity tiers 0..4', () => {
    const now = new Date(2026, 11, 29, 12, 0, 0).getTime();
    const days = buildHeatmap90Days({ '2026-12-29': 95, '2026-12-28': 25 }, now);
    assert.equal(days.length, 90);
    assert.equal(days[89].level, 4);
    assert.equal(days[88].level, 2);
    assert.equal(days[0].level, 0);
  });
});


