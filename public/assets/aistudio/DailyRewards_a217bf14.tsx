import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useT } from '../i18n';
import { useToast } from '../components/Toast';
import {
  CalendarIcon,
  GiftIcon,
  TrophyIcon,
  CheckIcon,
  LockIcon,
  CoinIcon
} from '../components/Icons';

interface DailyRewardConfig {
  day_number: number;
  reward_type: string;
  reward_amount: number;
  reward_item_id: number | null;
  is_milestone: boolean;
  milestone_name: string | null;
  claimed?: boolean;
}

interface DailyLoginStatus {
  streak_day: number;
  claimed_today: boolean;
  next_rewards: DailyRewardConfig[];
  milestones: DailyRewardConfig[];
}

export function DailyRewards() {
  const { t } = useT();
  const toast = useToast();

  const [status, setStatus] = useState<DailyLoginStatus | null>(null);
  const [config, setConfig] = useState<DailyRewardConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_daily_login_status');
      if (error) throw error;
      setStatus((data as unknown) as DailyLoginStatus);
    } catch (error) {
      console.error('Failed to load daily login status:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const loadConfig = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('daily_reward_config')
        .select('*')
        .order('day_number', { ascending: true });
      if (error) throw error;
      setConfig((data as unknown) as DailyRewardConfig[]);
    } catch (error) {
      console.error('Failed to load daily reward config:', error);
    }
  }, []);

  useEffect(() => {
    loadConfig();
  }, [loadConfig]);

  const handleClaim = async () => {
    if (claiming) return;
    if (status?.claimed_today) {
      toast(t('dailyRewards.claimed'), 'error');
      return;
    }

    setClaiming(true);
    try {
      const { data, error } = await supabase.rpc('claim_daily_login_reward');
      if (error) throw error;

      const result = (data as unknown) as {
        success: boolean;
        streak_day: number;
        reward_amount: number;
        is_milestone: boolean;
        milestone_name: string | null;
        next_milestone_day: number | null;
      };

      if (result.success) {
        if (result.is_milestone) {
          toast(`${t('dailyRewards.milestone')}! ${result.milestone_name} — +${result.reward_amount} YADRO`, 'success');
        } else {
          toast(`+${result.reward_amount} YADRO`, 'success');
        }
        await loadStatus();
      }
    } catch (error) {
      const msg = (error as Error).message;
      if (msg.includes('already_claimed')) {
        toast(t('dailyRewards.claimed'), 'error');
      } else {
        toast(msg, 'error');
      }
    } finally {
      setClaiming(false);
    }
  };

  const streakDay = status?.streak_day ?? 0;
  const claimedToday = status?.claimed_today ?? false;
  const todayReward = config.find(c => c.day_number === streakDay || c.day_number === (streakDay % 365 || 1));
  const nextRewards = status?.next_rewards ?? [];
  const milestones = status?.milestones ?? [];

  if (loading) {
    return (
      <div className="page">
        <div className="page-head">
          <div className="page-title">{t('dailyRewards.title')}</div>
          <div className="page-sub">{t('dailyRewards.subtitle')}</div>
        </div>
        <div className="card text-center" style={{ padding: 40 }}>
          <CalendarIcon size={32} className="mb-4 animate-spin text-yellow" />
          <div className="text-dim mt-8">{t('common.loading')}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="page grain">
      <div className="page-head mb-24">
        <div className="page-title">
          <GiftIcon size={28} className="mr-2 text-orange" />
          {t('dailyRewards.title')}
        </div>
        <div className="page-sub">{t('dailyRewards.subtitle')}</div>
      </div>

      {/* Streak header */}
      <div className="section-panel mb-24 gold-panel text-center" style={{ padding: 32 }}>
        <div className="mb-4 flex justify-center">
          {claimedToday ? (
            <div className="boss-emblem" style={{ background: 'conic-gradient(var(--green), #86efac, var(--green))' }}>
              <div className="emblem-inner"><CheckIcon size={48} className="text-green" /></div>
            </div>
          ) : (
            <div className="boss-emblem">
              <div className="emblem-inner"><GiftIcon size={48} className="text-gold animate-bounce" /></div>
            </div>
          )}
        </div>

        <h2 className="hero-name mb-1" style={{ fontSize: 32 }}>
          {streakDay} {t('dailyRewards.days')}
        </h2>
        <div className="text-dim small font-bold uppercase letter-spacing-1">{t('dailyRewards.streak')}</div>

        <div className="flex center justify-center gap-4 mt-8">
          <button
            className={`btn ${claimedToday ? 'btn-ghost' : 'btn-primary'} btn-lg rounded-full px-12`}
            onClick={handleClaim}
            disabled={claiming || claimedToday}
          >
            {claiming ? <CalendarIcon size={20} className="animate-spin mr-2" /> : null}
            {claimedToday ? t('dailyRewards.claimed') : t('dailyRewards.claim')}
          </button>
        </div>
      </div>

      {/* Today's reward */}
      {todayReward && (
        <div className="milestone-card mb-24">
          <div className="mc-icon">
            {todayReward.is_milestone ? <TrophyIcon size={28} /> : <CoinIcon size={28} />}
          </div>
          <div className="flex-1">
            <div className="tiny text-dim font-bold uppercase letter-spacing-1">{t('dailyRewards.todayReward')}</div>
            <div className="st-value" style={{ fontSize: 22 }}>{todayReward.reward_amount} YADRO</div>
            {todayReward.is_milestone && (
              <span className="badge badge-orange tiny mt-1">
                <TrophyIcon size={12} className="mr-1" /> {t('dailyRewards.milestone')}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Next rewards preview */}
      <div className="section-panel mb-24">
        <div className="card-title mb-6">{t('dailyRewards.nextMilestone')}</div>
        <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingBottom: 12 }}>
          {nextRewards.map((r) => (
            <div key={r.day_number} className="ach-tile" style={{
              minWidth: 100,
              background: r.is_milestone ? 'linear-gradient(180deg, rgba(45, 36, 28, 0.8), rgba(28, 22, 18, 0.8))' : '',
              borderColor: r.is_milestone ? 'var(--border-gold)' : ''
            }}>
              <div className="mb-2">
                {r.is_milestone ? <TrophyIcon size={24} className="text-yellow" /> : <CoinIcon size={24} />}
              </div>
              <div style={{ fontWeight: 900, fontSize: 18 }}>{r.day_number}</div>
              <div className="tiny text-dim font-bold uppercase letter-spacing-1">{t('dailyRewards.days')}</div>
              <div className="tiny font-bold text-orange mt-2">+{r.reward_amount} YADR</div>
            </div>
          ))}
        </div>
      </div>

      {/* Milestones */}
      <div className="section-panel">
        <div className="card-title mb-6">{t('dailyRewards.milestones')}</div>
        <div className="ach-grid">
          {milestones.map((m) => (
            <div key={m.day_number} className={`ach-tile ${m.claimed ? '' : 'locked'}`} style={{
              borderColor: m.claimed ? 'var(--green)' : '',
              background: m.claimed ? 'linear-gradient(180deg, rgba(30, 46, 36, 0.5), rgba(20, 28, 23, 0.5))' : ''
            }}>
              <div className="mb-2">
                <TrophyIcon size={32} className={m.claimed ? 'text-green' : 'text-dim'} />
              </div>
              <div style={{ fontWeight: 900, fontSize: 16 }}>{m.day_number} KUN</div>
              <div className="tiny font-bold text-orange mt-1">+{m.reward_amount} YADR</div>
              <div className="tiny text-dim mt-2 truncate font-bold uppercase" style={{ maxWidth: '100%' }}>{m.milestone_name}</div>
              <div className="mt-4">
                {m.claimed ? (
                  <span className="badge badge-green tiny px-4 rounded-full">
                    <CheckIcon size={12} className="mr-1" /> {t('dailyRewards.claimed')}
                  </span>
                ) : (
                  <span className="badge badge-muted tiny px-4 rounded-full">
                    <LockIcon size={12} className="mr-1" /> Yopiq
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
