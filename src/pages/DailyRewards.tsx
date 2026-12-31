import { useEffect, useState } from 'react';
import { Calendar, Check, Flame, Gift, Star } from 'lucide-react';
import { supabase, configured } from '../lib/supabase';
import { demoClaimDaily, loadDemoState } from '../lib/demoStore';
import { normalizeDailyLoginStatus } from '../lib/gameSync';
import { getDailyRewardForDay } from '../levels';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { useT } from '../i18n';

interface Props {
  refresh: () => Promise<void>;
}

const MILESTONES = [7, 14, 30, 60, 100, 180, 365];

export function DailyRewards({ refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [streakDay, setStreakDay] = useState(0);
  const [canClaim, setCanClaim] = useState(true);
  const [claimedMilestones, setClaimedMilestones] = useState<number[]>([]);
  const [claiming, setClaiming] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      if (!configured) {
        const s = loadDemoState();
        const today = new Date().toISOString().slice(0, 10);
        setStreakDay(s.dailyStreakDay || 0);
        setCanClaim(s.dailyClaimedDate !== today);
        setClaimedMilestones([...s.claimedMilestones]);
        setLoading(false);
        return;
      }
      const { data: statusData, error: statusError } = await supabase.rpc('get_daily_login_status');
      if (statusError) {
        toast('Kunlik mukofot holati yuklanmadi', 'error');
        return;
      }
      const norm = normalizeDailyLoginStatus(statusData);
      setStreakDay(norm.streakDay);
      setCanClaim(norm.canClaim);
      setClaimedMilestones(norm.claimedMilestones);
    } catch {
      toast('Kunlik mukofotlar yuklanmadi', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleClaim() {
    if (!canClaim || claiming) return;
    setClaiming(true);
    try {
      if (!configured) {
        const res = demoClaimDaily();
        toast(
          res.is_milestone
            ? `${res.milestone_name}! +${res.reward} YADRO`
            : `${res.streak_day}-kun mukofoti: +${res.reward} YADRO`,
          res.is_milestone ? 'levelup' : 'success'
        );
        await Promise.all([load(), refresh()]);
      } else {
        const { data, error } = await supabase.rpc('claim_daily_login_reward');
        if (error) {
          toast(
            error.message.includes('already_claimed')
              ? 'Bugungi mukofot allaqachon olingan'
              : error.message,
            'error'
          );
          await load();
          return;
        }
        const d = data as {
          reward?: number;
          reward_amount?: number;
          streak?: number;
          streak_day?: number;
          is_milestone?: boolean;
          milestone_name?: string | null;
        };
        const amt = d?.reward_amount ?? d?.reward ?? 0;
        const day = d?.streak_day ?? d?.streak ?? streakDay + 1;
        toast(
          d?.is_milestone && d?.milestone_name
            ? `${d.milestone_name}! +${amt} YADRO`
            : `${day}-kun mukofoti: +${amt} YADRO`,
          d?.is_milestone ? 'levelup' : 'success'
        );
        await Promise.all([load(), refresh()]);
      }
    } catch (e) {
      toast((e as Error).message || 'Mukofot olinmadi', 'error');
    } finally {
      setClaiming(false);
    }
  }

  const targetDay = canClaim ? Math.min(365, (streakDay || 0) + 1) : Math.max(1, streakDay);
  const todayReward = getDailyRewardForDay(targetDay);
  const nextMilestone = MILESTONES.find((m) => m > streakDay) ?? 365;
  const milestonePct = Math.min(100, (streakDay / nextMilestone) * 100);

  // 28-day rolling window around current streak
  const windowStart = Math.max(1, Math.min(365 - 27, Math.floor(Math.max(0, targetDay - 1) / 7) * 7 + 1));
  const days = Array.from({ length: 28 }, (_, i) => windowStart + i);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
          {t('dailyRewards.title')}
        </h1>
        <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">
          {t('dailyRewards.subtitle')}
        </p>
      </div>

      {/* Hero Claim Card */}
      <section className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-8 flex flex-col lg:flex-row lg:items-center gap-4 sm:gap-6">
        <div className="flex items-center gap-3.5 sm:gap-5">
          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-2xl bg-[#FF5C1A]/12 border border-[#FF5C1A]/35 flex items-center justify-center shrink-0">
            <Flame className="w-6 h-6 sm:w-8 sm:h-8 text-[#FF5C1A]" />
          </div>
          <div>
            <div className="font-mono text-[11px] sm:text-xs uppercase tracking-wider text-[#9398A6]">{t('dailyRewards.streak')}</div>
            <div className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none tabular-nums">
              {streakDay} <span className="text-lg sm:text-2xl text-[#6E7382]">{t('dailyRewards.days')}</span>
            </div>
            <p className="text-[11px] text-[#9398A6] mt-1 leading-snug">{t('dailyRewards.streakHint')}</p>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 lg:px-6 lg:border-x border-white/[0.07]">
          <div className="flex items-center justify-between font-mono text-xs tabular-nums">
            <span className="text-[#9398A6]">Keyingi marra: {nextMilestone}-kun</span>
            <span className="text-[#EAB308] font-bold">{Math.round(milestonePct)}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF5C1A] to-[#EAB308] transition-all duration-300"
              style={{ width: `${milestonePct}%` }}
            />
          </div>
          <div className="text-xs text-[#9398A6] flex items-center gap-2 font-mono">
            <span>{targetDay}-kun mukofoti:</span>
            <span className="inline-flex items-center gap-1 text-[#F5F2EB] font-bold tabular-nums">
              <CurrencyIcon size={14} /> +{todayReward.amount} YADRO
            </span>
            {todayReward.milestoneName && (
              <span className="text-[#EAB308]">· {todayReward.milestoneName}</span>
            )}
          </div>
        </div>

        <div className="shrink-0">
          {canClaim ? (
            <button
              type="button"
              disabled={claiming || loading}
              onClick={handleClaim}
              className="w-full lg:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-sm font-extrabold uppercase tracking-wider transition-colors whitespace-nowrap"
            >
              <Gift className="w-4 h-4" />
              {claiming ? 'Olinmoqda...' : `${targetDay}-kunni olish`}
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#4ADE80] text-sm font-bold uppercase tracking-wider whitespace-nowrap">
              <Check className="w-4 h-4" />
              {t('dailyRewards.claimed')}
            </div>
          )}
        </div>
      </section>

      {/* Milestones strip */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">{t('dailyRewards.milestones')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {MILESTONES.map((day) => {
            const info = getDailyRewardForDay(day);
            const reached = streakDay >= day || claimedMilestones.includes(day);
            return (
              <div
                key={day}
                className={`rounded-xl border p-4 text-center ${
                  reached
                    ? 'bg-[#191610] border-[#EAB308]/45'
                    : 'bg-[#111318] border-white/[0.08]'
                }`}
              >
                <div className="flex items-center justify-center gap-1 font-mono text-xs text-[#9398A6] tabular-nums">
                  <Star className={`w-3.5 h-3.5 ${reached ? 'text-[#EAB308]' : 'text-[#6E7382]'}`} fill={reached ? 'currentColor' : 'none'} />
                  {day}-kun
                </div>
                <div className="mt-2 inline-flex items-center gap-1 font-mono text-lg font-bold text-[#F5F2EB] tabular-nums">
                  <CurrencyIcon size={16} />
                  {info.amount.toLocaleString()}
                </div>
                <div className="text-[11px] text-[#9398A6] mt-1 leading-snug break-words">{info.milestoneName}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 28-day Calendar Grid */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#9398A6]" />
          <h2 className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
            Kunlar {windowStart} – {windowStart + 27}
          </h2>
        </div>

        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 sm:gap-2.5">
          {days.map((d) => {
            const r = getDailyRewardForDay(d);
            const claimed = d <= streakDay && (!canClaim || d < targetDay);
            const isToday = d === targetDay && canClaim;

            return (
              <div
                key={d}
                className={`rounded-xl border p-2.5 sm:p-3.5 flex flex-col items-center justify-between min-h-[96px] sm:min-h-[104px] text-center min-w-0 ${
                  isToday
                    ? 'bg-[#1B1510] border-[#FF5C1A]'
                    : claimed
                    ? 'bg-[#121614] border-[#22C55E]/25 opacity-80'
                    : r.isMilestone
                    ? 'bg-[#17150F] border-[#EAB308]/35'
                    : 'bg-[#111318] border-white/[0.07]'
                }`}
              >
                <div className="font-mono text-[10px] sm:text-xs text-[#9398A6] tabular-nums whitespace-nowrap">{d}-kun</div>
                <div className="inline-flex items-center gap-0.5 sm:gap-1 font-mono text-xs sm:text-sm font-bold text-[#F5F2EB] tabular-nums my-1 whitespace-nowrap">
                  <CurrencyIcon size={13} />+{r.amount}
                </div>
                <div className="text-[10px] sm:text-[11px] font-mono leading-tight break-words w-full">
                  {claimed ? (
                    <span className="inline-flex items-center justify-center gap-0.5 text-[#4ADE80]">
                      <Check className="w-3 h-3 shrink-0" /> Olindi
                    </span>
                  ) : isToday ? (
                    <span className="text-[#FF8047] font-bold">Bugun</span>
                  ) : r.isMilestone ? (
                    <span className="text-[#EAB308]">Marra</span>
                  ) : (
                    <span className="text-[#6E7382]">Kutilmoqda</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
