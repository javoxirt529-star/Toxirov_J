import { useEffect, useState } from 'react';
import { Check, Link2, Play, Target, Zap } from 'lucide-react';
import type { Profile } from '../App';
import {
  getQuestState,
  claimQuestReward,
  startQuestChain,
  type QuestState,
  type QuestWithProgress
} from '../lib/data';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
}

const DIFF_COLORS: Record<string, string> = {
  easy: '#4ADE80',
  medium: '#FACC15',
  hard: '#FF7847',
  extreme: '#F43F5E'
};

export function Missions({ refresh }: Props) {
  const toast = useToast();
  const [state, setState] = useState<QuestState | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'daily' | 'weekly' | 'chains'>('daily');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const qs = await getQuestState();
      setState(qs);
    } catch {
      toast('Vazifalar yuklanmadi', 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleClaim(q: QuestWithProgress) {
    setBusyKey(`q-${q.id}`);
    try {
      const res = await claimQuestReward(q.id, q.period_start);
      toast(`Mukofot olindi: +${res.xp_gained} XP · +${res.currency_gained} YADRO`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message || 'Mukofot olinmadi', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleStartChain(chainKey: string) {
    setBusyKey(`c-${chainKey}`);
    try {
      await startQuestChain(chainKey);
      toast('Zanjir boshlandi', 'success');
      await load();
    } catch (e) {
      toast((e as Error).message || 'Zanjir boshlanmadi', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  const dailyList = state?.daily ?? [];
  const weeklyList = state?.weekly ?? [];
  const chainsList = state?.chains ?? [];

  const renderQuestRow = (q: QuestWithProgress) => {
    const pct = Math.min(100, (q.progress / Math.max(1, q.target)) * 100);
    const diffColor = DIFF_COLORS[q.difficulty] ?? '#9398A6';
    const busy = busyKey === `q-${q.id}`;

    return (
      <div
        key={q.id}
        className={`rounded-xl bg-[#111318] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-5 transition-colors ${
          q.can_claim ? 'border-[#FF5C1A]/50' : q.claimed ? 'border-[#22C55E]/25 opacity-75' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-[11px] font-mono">
            <span className="uppercase font-semibold" style={{ color: diffColor }}>
              {q.difficulty}
            </span>
            <span className="text-white/20">·</span>
            <span className="text-[#9398A6] uppercase">{q.category}</span>
          </div>

          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
              {q.title}
            </h3>
            <p className="text-xs text-[#9398A6] mt-0.5">{q.description}</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-xs tabular-nums">
              <span className="text-[#9398A6]">
                Jarayon: <b className="text-[#F5F2EB]">{q.progress}</b> / {q.target}
              </span>
              <span className="text-[#C4C8D4]">{Math.round(pct)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${q.completed ? 'bg-[#22C55E]' : 'bg-[#FF5C1A]'}`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Rewards & Action */}
        <div className="sm:w-[190px] shrink-0 flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2.5 sm:gap-3 border-t sm:border-t-0 sm:border-l border-white/[0.06] pt-3 sm:pt-0 sm:pl-5">
          <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-x-3 gap-y-1 font-mono text-[11px] sm:text-xs tabular-nums">
            <span className="inline-flex items-center gap-1 text-[#FF8047] font-semibold whitespace-nowrap">
              <Zap className="w-3.5 h-3.5 shrink-0" /> +{q.reward_xp} XP
            </span>
            <span className="inline-flex items-center gap-1 text-[#EAB308] font-semibold whitespace-nowrap">
              <CurrencyIcon size={13} /> +{q.reward_currency}
            </span>
            {q.reward_battlepass_xp > 0 && (
              <span className="text-[#9398A6] whitespace-nowrap">+{q.reward_battlepass_xp} BP XP</span>
            )}
          </div>

          {q.claimed ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#22C55E]/15 text-[#4ADE80] text-xs font-bold uppercase whitespace-nowrap">
              <Check className="w-3.5 h-3.5" /> Olindi
            </span>
          ) : q.can_claim ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleClaim(q)}
              className="px-4 py-2 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
            >
              {busy ? '...' : 'Olish'}
            </button>
          ) : (
            <span className="text-[11px] sm:text-xs font-mono text-[#6E7382] whitespace-nowrap">Jarayonda</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
          Vazifalar
        </h1>
        <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">
          Kunlik, haftalik va zanjirli topshiriqlar orqali XP va YADRO yig‘ing.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar w-fit max-w-full">
        {([
          { id: 'daily', label: `Kunlik (${dailyList.length})` },
          { id: 'weekly', label: `Haftalik (${weeklyList.length})` },
          { id: 'chains', label: `Zanjirlar (${chainsList.length})` }
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl bg-[#111318] border border-white/[0.07] animate-pulse" />
          ))}
        </div>
      ) : tab === 'daily' ? (
        dailyList.length === 0 ? (
          <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
            <EmptyState icon={<Target className="w-5 h-5" />} title="Kunlik vazifalar yo‘q" />
          </div>
        ) : (
          <div className="space-y-3">{dailyList.map(renderQuestRow)}</div>
        )
      ) : tab === 'weekly' ? (
        weeklyList.length === 0 ? (
          <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
            <EmptyState icon={<Target className="w-5 h-5" />} title="Haftalik vazifalar yo‘q" />
          </div>
        ) : (
          <div className="space-y-3">{weeklyList.map(renderQuestRow)}</div>
        )
      ) : chainsList.length === 0 ? (
        <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
          <EmptyState icon={<Link2 className="w-5 h-5" />} title="Vazifa zanjirlari yo‘q" />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {chainsList.map((cs) => {
            const totalSteps = cs.total_steps || cs.chain.total_steps || 3;
            const target = cs.step_quest?.target_json?.value ?? 1;
            const stepPct = Math.min(100, (cs.step_progress / Math.max(1, target)) * 100);
            const busy = busyKey === `c-${cs.chain.key}`;

            return (
              <div
                key={cs.chain.key}
                className="rounded-xl bg-[#111318] border border-white/[0.08] p-6 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-wider text-[#9398A6]">
                      Bosqich {cs.current_step} / {totalSteps}
                    </div>
                    <h3 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] leading-tight mt-0.5">
                      {cs.chain.title}
                    </h3>
                  </div>
                  <div className="font-mono text-xs text-right tabular-nums shrink-0">
                    <div className="text-[#FF8047] font-bold">+{cs.chain.reward_xp} XP</div>
                    <div className="text-[#EAB308] font-bold inline-flex items-center gap-1 mt-0.5">
                      <CurrencyIcon size={13} /> +{cs.chain.reward_currency}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#9398A6]">{cs.chain.description}</p>

                {/* Step dots */}
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}>
                  {Array.from({ length: totalSteps }, (_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full ${
                        i < cs.current_step ? 'bg-[#22C55E]' : i === cs.current_step && cs.started ? 'bg-[#FF5C1A]' : 'bg-white/[0.08]'
                      }`}
                    />
                  ))}
                </div>

                {cs.started && !cs.completed && cs.step_quest && (
                  <div className="rounded-lg bg-[#171A22] border border-white/[0.06] p-3.5 space-y-2">
                    <div className="text-sm font-semibold text-[#F5F2EB]">{cs.step_quest.title}</div>
                    <div className="flex items-center justify-between font-mono text-xs tabular-nums text-[#9398A6]">
                      <span>{cs.step_progress} / {target}</span>
                      <span>{Math.round(stepPct)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                      <div className="h-full bg-[#FF5C1A]" style={{ width: `${stepPct}%` }} />
                    </div>
                  </div>
                )}

                <div className="mt-auto pt-2">
                  {cs.completed ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4ADE80] uppercase">
                      <Check className="w-4 h-4" /> Zanjir yakunlandi
                    </span>
                  ) : !cs.started ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStartChain(cs.chain.key)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" fill="currentColor" />
                      {busy ? 'Boshlanmoqda...' : 'Zanjirni boshlash'}
                    </button>
                  ) : (
                    <span className="text-xs font-mono text-[#FF8047]">Faol sinov</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
