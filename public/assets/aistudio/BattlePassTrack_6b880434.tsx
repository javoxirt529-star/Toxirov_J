import { useMemo } from 'react';
import type { BattlePassReward, BattlePassProgress } from '../pages/BattlePass';
import { CurrencyIcon } from './CurrencyIcon';
import { useT } from '../i18n';

const RARITY_COLORS: Record<string, string> = {
  'Oddiy': '#6b7280',
  'Noyob': '#3b82f6',
  'Epik': '#8b5cf6',
  'Afsonaviy': '#f59e0b',
  'mythic': '#ec4899',
  'limited': '#ef4444'
};

const RARITY_GLOW: Record<string, string> = {
  'Oddiy': 'rgba(107, 114, 128, 0.4)',
  'Noyob': 'rgba(59, 130, 246, 0.4)',
  'Epik': 'rgba(139, 92, 246, 0.4)',
  'Afsonaviy': 'rgba(245, 158, 11, 0.4)',
  'mythic': 'rgba(236, 72, 153, 0.4)',
  'limited': 'rgba(239, 68, 68, 0.4)'
};

interface Props {
  rewards: BattlePassReward[];
  progress: BattlePassProgress | null;
  currentLevel: number;
  trackType: 'free' | 'premium';
  isPremium: boolean;
  onClaimReward: (level: number, isMilestone: boolean) => void;
}

export function BattlePassTrack({ rewards, progress, currentLevel, trackType, isPremium, onClaimReward }: Props) {
  const { t } = useT();
  const claimedMilestones = progress?.claimed_milestones || [];

  const trackRewards = useMemo(() => {
    return rewards.filter(() => {
      if (trackType === 'free') return true;
      // Premium track gets all rewards including free ones
      return true;
    });
  }, [rewards, trackType]);

  const getRewardForLevel = (level: number, isMilestone: boolean) => {
    return trackRewards.find(reward => reward.level === level && reward.is_milestone === isMilestone);
  };

  // Group rewards by level for display
  const levelsToShow = useMemo(() => {
    const levels = new Set<number>();
    trackRewards.forEach(r => levels.add(r.level));
    // Also include current level and nearby levels
    for (let i = Math.max(1, currentLevel - 5); i <= Math.min(500, currentLevel + 15); i++) {
      levels.add(i);
    }
    return Array.from(levels).sort((a, b) => a - b);
  }, [trackRewards, currentLevel]);

  return (
    <div className="battlepass-track">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: 12 }}>
        {levelsToShow.map((level) => {
          const freeReward = getRewardForLevel(level, false);
          const milestoneReward = getRewardForLevel(level, true);
          const isCurrentLevel = level === currentLevel;
          const isUnlocked = level <= currentLevel;
          const isMilestone = level % 10 === 0;
          const isClaimed = isMilestone && claimedMilestones.includes(level);
          const canClaim = isMilestone && isUnlocked && !isClaimed && (trackType === 'free' || isPremium);

          // For premium track, show both free and premium rewards
          const showReward = trackType === 'free' ? freeReward : (milestoneReward || freeReward);
          const reward = showReward || { level, rarity: 'Oddiy', type: 'currency' as const, amount: 0, item_id: null, is_milestone: isMilestone };

          const rarityColor = RARITY_COLORS[reward.rarity] || RARITY_COLORS['Oddiy'];
          const glowColor = RARITY_GLOW[reward.rarity] || RARITY_GLOW['Oddiy'];

          return (
            <div
              key={level}
              className="bp-level-card"
              style={{
                position: 'relative',
                background: isCurrentLevel
                  ? 'linear-gradient(135deg, var(--card) 0%, var(--card-strong) 100%)'
                  : 'var(--card)',
                border: isCurrentLevel
                  ? '2px solid var(--orange)'
                  : (isMilestone && canClaim ? '2px solid var(--orange)' : '1px solid var(--border)'),
                borderRadius: 16,
                padding: 12,
                overflow: 'visible',
                boxShadow: isCurrentLevel ? `0 0 20px ${glowColor}` : 'none',
                transform: isCurrentLevel ? 'scale(1.02)' : 'none',
                transition: 'all 0.3s ease',
                opacity: (isUnlocked || trackType === 'free') ? 1 : 0.4
              }}
            >
              {/* Level Number */}
              <div style={{
                position: 'absolute',
                top: -10,
                left: '50%',
                transform: 'translateX(-50%)',
                width: 28,
                height: 28,
                borderRadius: '50%',
                background: isCurrentLevel
                  ? 'linear-gradient(135deg, var(--orange) 0%, var(--orange-soft) 100%)'
                  : (isMilestone ? rarityColor : 'var(--bg)'),
                color: isCurrentLevel || isMilestone ? '#000' : 'var(--text)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 900,
                fontSize: 12,
                border: isCurrentLevel ? '2px solid #000' : 'none',
                boxShadow: isCurrentLevel ? '0 0 10px var(--orange-glow)' : 'none',
                zIndex: 10
              }}>
                {level}
              </div>

              {/* Milestone Badge */}
              {isMilestone && (
                <div style={{
                  position: 'absolute',
                  top: -10,
                  right: -10,
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: canClaim ? 'var(--orange)' : (isClaimed ? 'var(--green)' : 'var(--bg)'),
                  color: canClaim || isClaimed ? '#000' : 'var(--text-dim)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 10,
                  fontWeight: 800,
                  border: '2px solid var(--border)',
                  zIndex: 10,
                  animation: canClaim ? 'pulse 1.5s infinite' : 'none'
                }}>
                  {isClaimed ? '✓' : '★'}
                </div>
              )}

              <div style={{ marginTop: 20, textAlign: 'center' }}>
                {/* Reward Icon/Content */}
                <div style={{
                  width: 56,
                  height: 56,
                  margin: '0 auto 8px',
                  borderRadius: 12,
                  background: `linear-gradient(135deg, ${rarityColor}22 0%, ${rarityColor}44 100%)`,
                  border: `1px solid ${rarityColor}66`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 24
                }}>
                  {reward.type === 'currency' && <CurrencyIcon size={28} />}
                  {reward.type === 'item' && <span>🎁</span>}
                  {reward.type === 'xp' && <span>⚡</span>}
                </div>

                {/* Reward Amount */}
                <div style={{
                  fontWeight: 700,
                  fontSize: 13,
                  color: rarityColor,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}>
                  {reward.type === 'currency' && reward.amount > 0 && `+${reward.amount}`}
                  {reward.type === 'item' && 'Skin'}
                  {reward.type === 'xp' && reward.amount > 0 && `+${reward.amount} XP`}
                  {reward.amount === 0 && reward.type !== 'item' && '—'}
                </div>

                {/* Claim Button for Milestones */}
                {isMilestone && isUnlocked && !isClaimed && (trackType === 'free' || isPremium) && (
                  <button
                    onClick={() => onClaimReward(level, true)}
                    className="btn btn-primary btn-sm mt-4"
                    style={{ width: '100%', fontSize: 11, padding: '6px 8px' }}
                  >
                    {t('battlepass.claim')}
                  </button>
                )}

                {isMilestone && isClaimed && (
                  <div className="text-dim tiny mt-4" style={{ color: 'var(--green)' }}>
                    ✓ {t('battlepass.claimed')}
                  </div>
                )}

                {isMilestone && !isUnlocked && (
                  <div className="text-dim tiny mt-4">
                    {t('battlepass.level')} {level}
                  </div>
                )}

                {!isMilestone && !isUnlocked && (
                  <div className="text-dim tiny mt-4" style={{ opacity: 0.5 }}>
                    {t('battlepass.locked')}
                  </div>
                )}
              </div>

              {/* Premium Only Indicator */}
              {trackType === 'premium' && !isPremium && !isUnlocked && (
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  background: 'rgba(0,0,0,0.7)',
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 5
                }}>
                  <span style={{ fontSize: 10, color: 'var(--orange)', fontWeight: 700 }}>💎 Premium</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}