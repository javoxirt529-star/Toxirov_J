import { useEffect, useState } from 'react';
import { Award, Crown, Lock, RotateCw, Sparkles } from 'lucide-react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import { supabase, configured } from '../lib/supabase';
import { loadDemoState, mutateDemo, pushDemoLedger } from '../lib/demoStore';
import { normalizeBattlePassRewards } from '../lib/gameSync';
import { GAME_CONFIG } from '../lib/gameConfig';
import { getBattlePassXpForLevel } from '../levels';
import { BattlePassTrack, type Reward } from '../components/BattlePassTrack';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';

interface BPState {
  level: number;
  xp: number;
  premium_until: string | null;
  claimed_milestones: number[];
  claimed_levels: number[];
}

interface Props {
  profile: Profile;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
}

const PREMIUM_COST = GAME_CONFIG.battlePassPremiumCost;
const PAGE_SIZE = GAME_CONFIG.battlePassPageSize;
const TOTAL_LEVELS = GAME_CONFIG.battlePassTotalLevels;

function generateDemoRewards(): Reward[] {
  const milestones: Record<number, { name: string; free: number; prem: number; tier: string; item?: number }> = {
    10: { name: 'Temir Nishi', free: 50, prem: 120, tier: 'rare' },
    25: { name: 'Olov Belgisi', free: 80, prem: 180, tier: 'epic' },
    50: { name: 'Kumush Toj', free: 150, prem: 320, tier: 'epic' },
    100: { name: 'Yuzlik Afsona', free: 300, prem: 600, tier: 'legendary' },
    200: { name: 'Titan Ruhi', free: 500, prem: 1000, tier: 'legendary' },
    300: { name: 'Osmon Zirhi', free: 700, prem: 1400, tier: 'mythic' },
    400: { name: 'Qadimiy Qirol', free: 900, prem: 1800, tier: 'mythic' },
    500: { name: 'Ajdaho Nafasi', free: 1500, prem: 3000, tier: 'mythic', item: 12 }
  };

  return Array.from({ length: TOTAL_LEVELS }, (_, idx) => {
    const level = idx + 1;
    const ms = milestones[level];
    if (ms) {
      return {
        level,
        free_currency: ms.free,
        premium_currency: ms.prem,
        free_item_id: null,
        premium_item_id: ms.item ?? null,
        is_milestone: true,
        milestone_name: ms.name,
        reward_tier: ms.tier
      };
    }
    const isMajor = level % 25 === 0;
    const isMid = level % 10 === 0;
    const tier = level >= 350 ? 'mythic' : level >= 200 ? 'legendary' : level >= 75 ? 'epic' : level >= 25 ? 'rare' : 'common';
    return {
      level,
      free_currency: isMajor ? 40 : isMid ? 20 : 10,
      premium_currency: isMajor ? 90 : isMid ? 45 : 25,
      free_item_id: null,
      premium_item_id: null,
      is_milestone: false,
      milestone_name: null,
      reward_tier: tier
    };
  });
}

const DEMO_REWARDS = generateDemoRewards();

export function BattlePass({ profile, wallet, refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [bp, setBp] = useState<BPState | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [track, setTrack] = useState<'free' | 'premium'>('free');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState<number | null>(null);
  const [buyingPremium, setBuyingPremium] = useState(false);
  const [pageIdx, setPageIdx] = useState(0);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      if (!configured) {
        const s = loadDemoState();
        setBp({
          level: s.bp.level,
          xp: s.bp.xp,
          premium_until: s.bp.premium_until,
          claimed_milestones: [...s.bp.claimed_milestones],
          claimed_levels: [...s.bp.claimed_levels]
        });
        setRewards(DEMO_REWARDS);
        setLoading(false);
        return;
      }

      const [
        { data: stateData, error: stateError },
        { data: rewardRows, error: rewardsError },
        { data: claimRows }
      ] = await Promise.all([
        supabase.rpc('get_battle_pass_state'),
        supabase.from('battle_pass_rewards').select('*').order('level', { ascending: true }).limit(1000),
        supabase.from('battle_pass_claims').select('level').eq('user_id', profile.id)
      ]);

      const normalizedRewards = normalizeBattlePassRewards((rewardRows as unknown[] | null) ?? []);
      if (stateError || rewardsError || normalizedRewards.length === 0) {
        const msg = t('battlepass.loadError');
        setLoadError(msg);
        setRewards([]);
        toast(msg, 'error');
        return;
      }

      const st = (stateData as Partial<BPState> | null) ?? {};
      const claimedFromTable = (claimRows as { level: number }[] | null)?.map((r) => r.level) ?? [];
      const mergedClaims = Array.from(new Set([...(st.claimed_levels ?? []), ...claimedFromTable]));
      setBp({
        level: st.level ?? 1,
        xp: st.xp ?? 0,
        premium_until: st.premium_until ?? null,
        claimed_milestones: st.claimed_milestones ?? [],
        claimed_levels: mergedClaims
      });
      setRewards(normalizedRewards);
    } catch {
      const msg = t('battlepass.loadError');
      setLoadError(msg);
      setRewards([]);
      toast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id]);

  const isPremium = Boolean(bp?.premium_until && Date.parse(bp.premium_until) > Date.now());
  const currentLevel = bp?.level ?? 1;
  const xpNeeded = getBattlePassXpForLevel(currentLevel);
  const xpPct = Math.min(100, ((bp?.xp ?? 0) / xpNeeded) * 100);

  async function handleBuyPremium() {
    if (isPremium || buyingPremium || loading || loadError || rewards.length === 0) return;
    if ((wallet?.balance ?? 0) < PREMIUM_COST) {
      toast(`Kamida ${PREMIUM_COST} YADRO kerak`, 'error');
      return;
    }
    setBuyingPremium(true);
    try {
      if (!configured) {
        mutateDemo((s) => {
          if (s.balance < PREMIUM_COST) throw new Error('YADRO yetarli emas');
          pushDemoLedger(s, -PREMIUM_COST, 'battle_pass_premium', 'bp_season_1');
          s.bp.premium_until = new Date(Date.now() + 30 * 86400000).toISOString();
        });
        toast('Premium Battle Pass faollashtirildi', 'levelup');
        await Promise.all([load(), refresh()]);
      } else {
        const { error } = await supabase.rpc('purchase_battle_pass_premium');
        if (error) {
          toast(
            error.message.includes('schema cache')
              ? 'Serverda purchase_battle_pass_premium funksiyasi hali yangilanmagan'
              : error.message,
            'error'
          );
          return;
        }
        toast('Premium Battle Pass faollashtirildi', 'levelup');
        await Promise.all([load(), refresh()]);
      }
    } catch (e) {
      toast((e as Error).message || 'Premium sotib olinmadi', 'error');
    } finally {
      setBuyingPremium(false);
    }
  }

  async function handleClaim(level: number, isMilestone: boolean) {
    setClaiming(level);
    try {
      if (!configured) {
        const reward = rewards.find((r) => r.level === level);
        if (!reward) return;
        const amount = track === 'premium' ? reward.premium_currency : reward.free_currency;
        const itemId = track === 'premium' ? reward.premium_item_id : reward.free_item_id;
        mutateDemo((s) => {
          if (isMilestone) {
            if (!s.bp.claimed_milestones.includes(level)) s.bp.claimed_milestones.push(level);
          } else {
            if (!s.bp.claimed_levels.includes(level)) s.bp.claimed_levels.push(level);
          }
          if (amount > 0) pushDemoLedger(s, amount, 'battle_pass_reward', `bp_${level}`);
          if (itemId && !s.ownedItems.includes(itemId)) s.ownedItems.push(itemId);
        });
        toast(`${level}-daraja mukofoti olindi (+${amount} YADRO)`, 'success');
        await Promise.all([load(), refresh()]);
      } else {
        const { error } = await supabase.rpc('claim_battle_pass_reward', {
          p_level: level,
          p_is_milestone: isMilestone
        });
        if (error) {
          toast(error.message, 'error');
          return;
        }
        toast(`${level}-daraja mukofoti olindi`, 'success');
        await Promise.all([load(), refresh()]);
      }
    } catch (e) {
      toast((e as Error).message || 'Mukofot olinmadi', 'error');
    } finally {
      setClaiming(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(rewards.length / PAGE_SIZE));
  const clampedPage = Math.min(pageIdx, totalPages - 1);
  const visibleRewards = rewards.slice(clampedPage * PAGE_SIZE, (clampedPage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('battlepass.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">
            {t('battlepass.subtitle')}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-mono text-[#9398A6]">
          <Sparkles className="w-4 h-4 text-[#EC4899] shrink-0" />
          <span>500-daraja:</span>
          <span className="text-[#F472B6] font-bold">MYTHIC</span>
        </div>
      </div>

      {/* Season Progress Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-24 w-72 h-72 rounded-full bg-[#EAB308]/10 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-6">
          {/* Level ring */}
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-[#1A1610] border border-[#EAB308]/40 flex flex-col items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-[#EAB308] mb-0.5" />
              <span className="font-mono text-lg font-bold text-[#F5F2EB] leading-none tabular-nums">
                {currentLevel}
              </span>
            </div>
            <div>
              <div className="text-xs font-mono text-[#9398A6] uppercase tracking-wider">Mavsum darajasi</div>
              <div className="font-display text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none mt-0.5 tabular-nums">
                {currentLevel} <span className="text-2xl text-[#6E7382]">/ {TOTAL_LEVELS}</span>
              </div>
            </div>
          </div>

          {/* XP bar */}
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between font-mono text-xs tabular-nums">
              <span className="text-[#9398A6]">
                XP: <b className="text-[#F5F2EB]">{(bp?.xp ?? 0).toLocaleString()}</b> / {xpNeeded.toLocaleString()}
              </span>
              <span className="text-[#EAB308] font-bold">{xpPct.toFixed(1)}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FF5C1A] to-[#EAB308] transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="text-[11px] font-mono text-[#6E7382]">
              {isPremium
                ? `Premium faol · ${new Date(bp!.premium_until!).toLocaleDateString()} gacha`
                : 'Push-up, boss janglari va vazifalar orqali Battle Pass XP to‘plang.'}
            </div>
          </div>

          {/* Premium CTA */}
          {isPremium ? (
            <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#EAB308]/15 border border-[#EAB308]/40 text-[#FDE047] text-sm font-bold uppercase tracking-wider whitespace-nowrap shrink-0">
              <Crown className="w-4 h-4" />
              {t('battlepass.premiumActive')}
            </div>
          ) : (
            <button
              type="button"
              disabled={buyingPremium || loading || Boolean(loadError) || rewards.length === 0}
              onClick={handleBuyPremium}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-[#EAB308] hover:bg-[#FACC15] disabled:opacity-50 disabled:cursor-not-allowed text-[#09090B] text-sm font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-4 h-4" />
              {buyingPremium ? t('common.loading') : t('battlepass.getPremium').split('·')[0].trim()}
              <span className="inline-flex items-center gap-1 pl-2 border-l border-[#09090B]/20 font-mono text-xs tabular-nums">
                <CurrencyIcon size={14} />
                {PREMIUM_COST}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Track Switch + Tier Range Jump */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3">
        <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] w-full sm:w-fit">
          <button
            type="button"
            onClick={() => setTrack('free')}
            className={`px-3 sm:px-4 py-2 rounded-md text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
              track === 'free' ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
            }`}
          >
            {t('battlepass.freeTrack')}
          </button>
          <button
            type="button"
            onClick={() => setTrack('premium')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-md text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer ${
              track === 'premium' ? 'bg-[#EAB308] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
            }`}
          >
            {!isPremium && <Lock className="w-3.5 h-3.5 shrink-0" />}
            {t('battlepass.premiumTrack')}
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
          {Array.from({ length: totalPages }, (_, i) => {
            const start = i * PAGE_SIZE + 1;
            const end = Math.min(TOTAL_LEVELS, (i + 1) * PAGE_SIZE);
            const active = clampedPage === i;
            return (
              <button
                key={i}
                type="button"
                onClick={() => setPageIdx(i)}
                className={`px-2.5 py-1.5 rounded-md font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 tabular-nums transition-colors cursor-pointer ${
                  active ? 'bg-white/12 text-[#F5F2EB]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
                }`}
              >
                {start}–{end}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rewards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 xl:grid-cols-10 gap-2.5">
          {Array.from({ length: 20 }).map((_, i) => (
            <div key={i} className="h-[126px] rounded-xl bg-[#111318] border border-white/[0.06] animate-pulse" />
          ))}
        </div>
      ) : loadError || rewards.length === 0 ? (
        <div className="rounded-2xl bg-[#111318] border border-[#EF4444]/30 px-5 py-10 text-center space-y-4">
          <p className="text-sm text-[#FCA5A5] max-w-md mx-auto">
            {loadError || t('battlepass.loadError')}
          </p>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            {t('battlepass.retry')}
          </button>
        </div>
      ) : (
        <BattlePassTrack
          rewards={visibleRewards}
          currentLevel={currentLevel}
          claimedMilestones={bp?.claimed_milestones ?? []}
          claimedLevels={bp?.claimed_levels ?? []}
          isPremium={isPremium}
          track={track}
          onClaim={handleClaim}
          claiming={claiming}
        />
      )}
    </div>
  );
}
