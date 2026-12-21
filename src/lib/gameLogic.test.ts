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
