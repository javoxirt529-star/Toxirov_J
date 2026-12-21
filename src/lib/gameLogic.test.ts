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
  isBossUnlocked,
  isRealmUnlocked,
  totalXpForLevel,
  xpToNext
} from '../levels.ts';
import { FULL_SKIN_CATALOG } from './skinCatalog.ts';
import {
  applyBucketDelta,
  computeBucketSpendPlan,
  computeReconciliation,
  computeSpendableTotal
} from './economy.ts';
import {
  DEFAULT_YADRO_PACKAGES,
  canTransitionOrderStatus,
  formatMinorMoney,
  getPackagePriceMinor,
  totalPackageYadro
} from './payments.ts';
import {
  normalizeBattlePassRewards,
  normalizeDailyLoginStatus,
  normalizeDuelState
} from './gameSync.ts';
import { TRANSLATIONS } from '../i18n/translations.ts';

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

  it('exposes 5 realms of 10 bosses each with 10 unique artworks per realm', () => {
    assert.equal(REALMS.length, 5);
    assert.equal(BOSSES.length, 50);
    for (const realm of REALMS) {
      const list = getBossesInRealm(realm.id);
      assert.equal(list.length, 10, `Realm ${realm.id} must have 10 bosses`);
      const artKeys = new Set(list.map((b) => b.artKey));
      assert.equal(artKeys.size, 10, `Realm ${realm.id} must have 10 unique boss portraits`);
    }
    const first = getBoss(1);
    const second = getBoss(13);
    const finalBoss = getBoss(50);
    assert.ok(first && second && finalBoss);
    assert.equal(isBossUnlocked(first, 1, []), true);
    assert.equal(isBossUnlocked(second, 1, []), false);
    assert.equal(isBossUnlocked(second, 1, [1]), true);
    assert.equal(isRealmUnlocked(REALMS[1], 5, []), false);
    assert.equal(isRealmUnlocked(REALMS[1], 5, [18]), true);
    assert.equal(isRealmUnlocked(REALMS[1], 10, []), true);
    assert.equal(isRealmUnlocked(REALMS[3], 40, []), false);
    assert.equal(isRealmUnlocked(REALMS[3], 50, []), true);
    assert.equal(isRealmUnlocked(REALMS[4], 70, []), false);
    assert.equal(isRealmUnlocked(REALMS[4], 75, []), true);
    assert.equal(isBossUnlocked(finalBoss, 99, []), false);
    assert.equal(isBossUnlocked(finalBoss, 100, []), true);
    assert.equal(WELCOME_BONUS_YADRO, 100);
  });

  it('computes 365-day daily reward milestones and BP XP curve', () => {
    const d1 = getDailyRewardForDay(1);
    assert.equal(d1.isMilestone, false);
    assert.ok(d1.amount >= 10);

    const d7 = getDailyRewardForDay(7);
    assert.equal(d7.isMilestone, true);
    assert.equal(d7.amount, 100);

    const d365 = getDailyRewardForDay(365);
    assert.equal(d365.isMilestone, true);
    assert.equal(d365.amount, 10000);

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
