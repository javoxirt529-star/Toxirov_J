import { useEffect, useState, useCallback } from 'react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import { supabase } from '../lib/supabase';
import { useT } from '../i18n';
import { useToast } from '../components/Toast';
import { BattlePassTrack } from '../components/BattlePassTrack';
import {
  LockIcon,
  StarIcon,
  TrophyIcon,
  
  BattlePassIcon,
  CheckIcon
} from '../components/Icons';

export interface BattlePassProgress {
  user_id: string;
  level: number;
  xp: number;
  free_track: boolean;
  premium_until: string | null;
  claimed_milestones: number[];
}

export interface BattlePassReward {
  id: number;
  level: number;
  rarity: string;
  type: 'currency' | 'item' | 'xp';
  amount: number;
  item_id: number | null;
  is_milestone: boolean;
}

interface BattlePassState {
  progress: BattlePassProgress | null;
  rewards: BattlePassReward[];
  loading: boolean;
}

const RARITY_COLORS: Record<string, string> = {
  'Oddiy': '#6b7280',
  'Noyob': '#3b82f6',
  'Epik': '#8b5cf6',
  'Afsonaviy': '#f59e0b',
  'mythic': '#ec4899',
  'limited': '#ef4444'
};

export function BattlePass({ profile, wallet }: { profile: Profile; wallet: Wallet | null }) {
  const { t } = useT();
  const toast = useToast();
  const [state, setState] = useState<BattlePassState>({
    progress: null,
    rewards: [],
    loading: true
  });
  const [activeTab, setActiveTab] = useState<'free' | 'premium'>('free');

  const loadBattlePass = useCallback(async () => {
    try {
      // Load user's battle pass progress
      const { data: progress } = await supabase
        .from('battle_pass_progress')
        .select('*')
        .eq('user_id', profile.id)
        .maybeSingle();

      // Load all battle pass rewards
      const { data: rewards } = await supabase
        .from('battle_pass_rewards')
        .select('*')
        .order('level', { ascending: true });

      setState({
        progress: progress as BattlePassProgress | null,
        rewards: (rewards as BattlePassReward[]) || [],
        loading: false
      });
    } catch (error) {
      console.error('Failed to load battle pass:', error);
      setState(s => ({ ...s, loading: false }));
    }
  }, [profile.id]);

  useEffect(() => {
    loadBattlePass();
  }, [loadBattlePass]);

  const handlePremiumUpgrade = async () => {
    if (!wallet) return;

    // Premium pass costs 500 YADRO for example
    const PREMIUM_COST = 500;

    if ((wallet.balance ?? 0) < PREMIUM_COST) {
      toast('YADRO yetarli emas! Premium uchun 500 YADRO kerak.', 'error');
      return;
    }

    try {
      const { error } = await supabase.rpc('purchase_battle_pass_premium', {
        p_cost: PREMIUM_COST
      });

      if (error) throw error;

      toast('Premium Battle Pass faollashtirildi! 🎉', 'success');
      await loadBattlePass();
    } catch (error) {
      const msg = (error as Error).message;
      if (msg.includes('already_premium')) {
        toast('Sizda allaqachon Premium faol', 'error');
      } else {
        toast(msg, 'error');
      }
    }
  };

  const isPremium = !!(state.progress?.premium_until && new Date(state.progress.premium_until) > new Date());
  const currentLevel = state.progress?.level ?? 1;
  const currentXP = state.progress?.xp ?? 0;
  const xpForNextLevel = currentLevel * 100; // XP formula: level * 100
  const xpProgress = xpForNextLevel > 0 ? (currentXP / xpForNextLevel) * 100 : 0;

  if (state.loading) {
    return (
      <div className="page">
        <div className="page-head">
          <div className="page-title">{t('battlepass.title')}</div>
          <div className="page-sub">{t('battlepass.subtitle')}</div>
        </div>
        <div className="card text-center" style={{ padding: 40 }}>
          <StarIcon size={32} className="mb-4 animate-spin text-yellow" />
          <div className="text-dim mt-8">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <BattlePassIcon size={28} className="mr-2 text-orange" />
          {t('battlepass.title')}
        </div>
        <div className="page-sub">{t('battlepass.subtitle')}</div>
      </div>

      {/* Battle Pass Header with Level/XP */}
      <div className="section-panel mb-24 gold-panel" style={{ padding: 26 }}>
        <div className="row center" style={{ gap: 28, flexWrap: 'wrap' }}>
          <div className="row center" style={{ gap: 16 }}>
            <div className="boss-emblem" style={{ width: 84, height: 84 }}>
              <div className="emblem-inner" style={{ fontSize: 32, color: 'var(--gold)' }}>
                {currentLevel}
              </div>
            </div>
            <div>
              <div className="st-label">{t('battlepass.level')}</div>
              <div className="st-value" style={{ fontSize: 30, color: 'var(--orange)' }}>{currentLevel} <span className="small text-dim">/ 500</span></div>
            </div>
          </div>

          <div style={{ flex: 1, minWidth: 240 }}>
            <div className="xp-meta mb-2">
              <span className="font-bold uppercase letter-spacing-1">{t('battlepass.xp')}: <b>{currentXP.toLocaleString()}</b> / {xpForNextLevel.toLocaleString()}</span>
              <span className="xp-pct">{xpProgress.toFixed(1)}%</span>
            </div>
            <div className="xpbar-lg">
              <div className="xpbar-fill" style={{ width: `${Math.min(xpProgress, 100)}%` }} />
            </div>
          </div>

          {isPremium ? (
            <div style={{ textAlign: 'right' }}>
              <div className="badge badge-orange" style={{ padding: '8px 16px', fontSize: 13 }}>
                <StarIcon size={16} className="mr-2 text-yellow" /> {t('battlepass.premiumActive')}
              </div>
              <div className="text-dim tiny font-bold mt-2 uppercase letter-spacing-1">
                {t('battlepass.expires')} {new Date(state.progress!.premium_until!).toLocaleDateString()}
              </div>
            </div>
          ) : (
            <button className="btn btn-gold btn-lg rounded-full px-8" onClick={handlePremiumUpgrade}>
              <StarIcon size={20} className="mr-2" /> {t('battlepass.getPremium')}
            </button>
          )}
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="tabs-premium mb-18">
        <button
          className={`tab ${activeTab === 'free' ? 'active' : ''}`}
          onClick={() => setActiveTab('free')}
        >
          {t('battlepass.freeTrack')}
        </button>
        <button
          className={`tab ${activeTab === 'premium' ? 'active' : ''}`}
          onClick={() => setActiveTab('premium')}
          style={{ opacity: isPremium ? 1 : 0.6 }}
        >
          <StarIcon size={14} className="mr-2" />
          {t('battlepass.premiumTrack')}
          {!isPremium && <LockIcon size={13} className="ml-2" />}
        </button>
      </div>

      {/* Battle Pass Tracks */}
      <BattlePassTrack
        rewards={state.rewards}
        progress={state.progress}
        currentLevel={currentLevel}
        trackType={activeTab}
        isPremium={isPremium}
        onClaimReward={async (level: number, isMilestone: boolean) => {
          try {
            const { error } = await supabase.rpc('claim_battle_pass_reward', {
              p_level: level,
              p_is_milestone: isMilestone
            });
            if (error) throw error;
            toast(`${t('battlepass.rewardClaimed')} +${level}`, 'success');
            await loadBattlePass();
          } catch (error) {
            toast((error as Error).message, 'error');
          }
        }}
      />

      {/* Milestone Highlights */}
      <div className="section-panel mt-24">
        <div className="card-title mb-6"><TrophyIcon size={18} className="text-gold" /> {t('battlepass.milestones')}</div>
        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 12 }}>
          {[10, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500].map((milestone) => {
            const reward = state.rewards.find(r => r.level === milestone && r.is_milestone);
            const claimed = state.progress?.claimed_milestones?.includes(milestone);
            const available = currentLevel >= milestone;
            const rCol = reward ? RARITY_COLORS[reward.rarity] : 'var(--text)';

            return (
              <div key={milestone} className="ach-tile" style={{
                minWidth: 100,
                opacity: claimed ? 0.6 : (available ? 1 : 0.45),
                borderColor: claimed ? 'var(--green)' : (available ? 'var(--orange)' : 'var(--border)'),
                background: available ? 'linear-gradient(180deg, rgba(45, 36, 28, 0.8), rgba(28, 22, 18, 0.8))' : '',
                position: 'relative'
              }}>
                {claimed && (
                  <div style={{ position: 'absolute', top: -8, right: -8, background: 'var(--green)', color: '#000', borderRadius: '50%', width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckIcon size={14} />
                  </div>
                )}
                <div style={{ fontWeight: 900, fontSize: 18, color: rCol }}>
                  {milestone}
                </div>
                <div className="tiny text-dim font-bold uppercase letter-spacing-1">{t('battlepass.level')}</div>
                {reward && (
                  <div className="tiny mt-4 font-bold" style={{ color: rCol }}>
                    {reward.type === 'currency' ? `+${reward.amount} YADR` : reward.type === 'item' ? '🎁 SKIN' : '+XP'}
                  </div>
                )}
                {milestone === 500 && (
                  <div className="tiny mt-2 font-bold text-orange" style={{ textShadow: '0 0 8px var(--orange-glow)' }}>MIFIK</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mythic Skin Preview at Level 500 */}
      {currentLevel >= 500 && (
        <div className="section-panel gold-panel mt-24 text-center">
          <TrophyIcon size={52} className="mb-4 text-gold animate-bounce" />
          <h2 className="hero-name" style={{ fontSize: 28, marginBottom: 8 }}>
            {t('battlepass.mythicUnlocked')}
          </h2>
          <p className="hero-sub mx-auto">{t('battlepass.mythicDesc')}</p>
        </div>
      )}
    </div>
  );
}