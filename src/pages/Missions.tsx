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
import { useT } from '../i18n';
import type { Lang } from '../i18n/translations';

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

/** Translates known server/English quest titles & descriptions into player's language. */
const QUEST_LOCALES: Record<string, Record<Lang, { title: string; desc: string }>> = {
  daily_push_20: {
    uz: { title: 'Isinish: 20 push-up', desc: 'Bugungi mashg‘ulotda 20 ta to‘g‘ri push-up bajaring.' },
    ru: { title: 'Разминка: 20 отжиманий', desc: 'Выполните 20 чистых отжиманий за сегодня.' },
    en: { title: 'Warm-up: 20 push-ups', desc: 'Complete 20 clean push-ups today.' }
  },
  daily_boss_1: {
    uz: { title: 'Arena sinovi', desc: 'Bugun kamida 1 ta bossni mag‘lub eting.' },
    ru: { title: 'Испытание арены', desc: 'Победите хотя бы 1 босса сегодня.' },
    en: { title: 'Arena Trial', desc: 'Defeat at least 1 boss today.' }
  },
  daily_push_50: {
    uz: { title: 'Temir seriya: 50 push-up', desc: 'Bir kunda 50 ta push-up bilan kuchingizni isbotlang.' },
    ru: { title: 'Железная серия: 50 отжиманий', desc: 'Докажите силу: 50 отжиманий за один день.' },
    en: { title: 'Iron Set: 50 push-ups', desc: 'Prove your strength with 50 push-ups in a day.' }
  },
  weekly_push_200: {
    uz: { title: 'Haftalik intizom', desc: 'Hafta davomida 200 ta push-up bajaring.' },
    ru: { title: 'Недельная дисциплина', desc: 'Выполните 200 отжиманий за неделю.' },
    en: { title: 'Weekly Discipline', desc: 'Complete 200 push-ups this week.' }
  },
  weekly_boss_5: {
    uz: { title: 'Boss ovchisi', desc: 'Bir haftada 5 ta bossni mag‘lub eting.' },
    ru: { title: 'Охотник на боссов', desc: 'Победите 5 боссов за неделю.' },
    en: { title: 'Boss Hunter', desc: 'Defeat 5 bosses this week.' }
  },
  chain_novice_path: {
    uz: { title: 'Yangi jangchi yo‘li', desc: '3 bosqichli boshlang‘ich sinovni yakunlang va noyob mukofot oling.' },
    ru: { title: 'Путь новичка', desc: 'Пройдите 3 этапа и получите награду.' },
    en: { title: 'Novice Path', desc: 'Complete the 3-step starter challenge for a bonus reward.' }
  },
  chain_boss_hunter: {
    uz: { title: 'Titanlar ovchisi', desc: 'Eng og‘ir 3 bosqichli arena zanjiri.' },
    ru: { title: 'Охотник на титанов', desc: 'Сложнейшая 3-этапная цепочка арены.' },
    en: { title: 'Titan Hunter', desc: 'The toughest 3-step arena challenge chain.' }
  }
};

function translateRawEnglishTitle(raw: string, target: number, category: string, lang: Lang): string {
  const lower = raw.toLowerCase();
  if (lower.includes('push-up') || lower.includes('pushup') || category === 'pushups') {
    if (lang === 'uz') return `${target} ta push-up bajaring`;
    if (lang === 'ru') return `Выполните ${target} отжиманий`;
    return `Do ${target} push-ups`;
  }
  if (lower.includes('boss') || category === 'bosses' || category === 'bosses_defeated') {
    if (lang === 'uz') return `${target} ta bossni yenging`;
    if (lang === 'ru') return `Победите ${target} боссов`;
    return `Defeat ${target} bosses`;
  }
  if (lower.includes('duel') || category === 'duels' || category === 'duels_won') {
    if (lang === 'uz') return `${target} ta duelta g‘alaba qozoning`;
    if (lang === 'ru') return `Победите в ${target} дуэлях`;
    return `Win ${target} duels`;
  }
  return raw;
}

export function Missions({ refresh }: Props) {
  const { t, lang } = useT();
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
      toast(t('missions.loadError'), 'error');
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
      toast(`${t('missions.claimed')}: +${res.xp_gained} XP · +${res.currency_gained} YADRO`, 'success');
      await Promise.all([load(), refresh()]);
    } catch (e) {
      toast((e as Error).message || t('common.error'), 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function handleStartChain(chainKey: string) {
    setBusyKey(`c-${chainKey}`);
    try {
      await startQuestChain(chainKey);
      toast(t('missions.chainStarted'), 'success');
      await load();
    } catch (e) {
      toast((e as Error).message || t('common.error'), 'error');
    } finally {
      setBusyKey(null);
    }
  }

  function diffLabel(diff: string): string {
    const d = diff.toLowerCase();
    if (d === 'easy') return t('missions.diffEasy');
    if (d === 'medium') return t('missions.diffMedium');
    if (d === 'hard') return t('missions.diffHard');
    if (d === 'extreme') return t('missions.diffExtreme');
    return diff;
  }

  function catLabel(cat: string): string {
    const c = cat.toLowerCase();
    if (c.includes('push')) return t('missions.catPushups');
    if (c.includes('boss')) return t('missions.catBosses');
    if (c.includes('duel')) return t('missions.catDuels');
    if (c.includes('streak')) return t('missions.catStreak');
    return cat;
  }

  function localizedQuestText(q: QuestWithProgress): { title: string; desc: string } {
    const mapped = QUEST_LOCALES[q.key]?.[lang];
    if (mapped) return mapped;
    // If server returned English text while user is in Uzbek/Russian, localize safely
    const looksEnglish = /[a-z]{3,}/i.test(q.title) && !/[‘’'ўқғҳёя]/i.test(q.title) && lang !== 'en';
    if (looksEnglish) {
      return {
        title: translateRawEnglishTitle(q.title, q.target, q.category, lang),
        desc: translateRawEnglishTitle(q.description || q.title, q.target, q.category, lang)
      };
    }
    return { title: q.title, desc: q.description };
  }

  const dailyList = state?.daily ?? [];
  const weeklyList = state?.weekly ?? [];
  const chainsList = state?.chains ?? [];

  const renderQuestRow = (q: QuestWithProgress) => {
    const pct = Math.min(100, (q.progress / Math.max(1, q.target)) * 100);
    const diffColor = DIFF_COLORS[q.difficulty] ?? '#9398A6';
    const busy = busyKey === `q-${q.id}`;
    const txt = localizedQuestText(q);

    return (
      <div
        key={q.id}
        className={`rounded-xl bg-[#111318] border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-5 transition-colors ${
          q.can_claim ? 'border-[#FF5C1A]/50' : q.claimed ? 'border-[#22C55E]/25 opacity-75' : 'border-white/[0.08]'
        }`}
      >
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="uppercase font-semibold" style={{ color: diffColor }}>
              {diffLabel(q.difficulty)}
            </span>
            <span className="text-white/20">·</span>
            <span className="text-[#9398A6] uppercase">{catLabel(q.category)}</span>
          </div>

          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
              {txt.title}
            </h3>
            <p className="text-xs sm:text-sm text-[#9398A6] mt-0.5">{txt.desc}</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-xs tabular-nums">
              <span className="text-[#9398A6]">
                {t('missions.chainProgress')}: <b className="text-[#F5F2EB]">{q.progress}</b> / {q.target}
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
          <div className="flex flex-wrap sm:flex-col items-center sm:items-end gap-x-3 gap-y-1 font-mono text-xs tabular-nums">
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
              <Check className="w-3.5 h-3.5" /> {t('missions.claimed')}
            </span>
          ) : q.can_claim ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleClaim(q)}
              className="px-4 py-2 min-h-[42px] rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
            >
              {busy ? '...' : t('missions.claim')}
            </button>
          ) : (
            <span className="text-xs font-mono text-[#9398A6] whitespace-nowrap">{t('missions.inProgress')}</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
          {t('missions.title')}
        </h1>
        <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">
          {t('missions.subtitle')}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar w-fit max-w-full">
        {([
          { id: 'daily', label: `${t('missions.dailyTab')} (${dailyList.length})` },
          { id: 'weekly', label: `${t('missions.weeklyTab')} (${weeklyList.length})` },
          { id: 'chains', label: `${t('missions.chainsTab')} (${chainsList.length})` }
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3 sm:px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
            <EmptyState icon={<Target className="w-5 h-5" />} title={t('missions.emptyDaily')} />
          </div>
        ) : (
          <div className="space-y-3">{dailyList.map(renderQuestRow)}</div>
        )
      ) : tab === 'weekly' ? (
        weeklyList.length === 0 ? (
          <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
            <EmptyState icon={<Target className="w-5 h-5" />} title={t('missions.emptyWeekly')} />
          </div>
        ) : (
          <div className="space-y-3">{weeklyList.map(renderQuestRow)}</div>
        )
      ) : chainsList.length === 0 ? (
        <div className="bg-[#111318] border border-white/[0.08] rounded-xl">
          <EmptyState icon={<Link2 className="w-5 h-5" />} title={t('missions.noChains')} />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {chainsList.map((cs) => {
            const totalSteps = cs.total_steps || cs.chain.total_steps || 3;
            const target = cs.step_quest?.target_json?.value ?? 1;
            const stepPct = Math.min(100, (cs.step_progress / Math.max(1, target)) * 100);
            const busy = busyKey === `c-${cs.chain.key}`;
            const chainLoc = QUEST_LOCALES[cs.chain.key]?.[lang];

            return (
              <div
                key={cs.chain.key}
                className="rounded-xl bg-[#111318] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-wider text-[#9398A6]">
                      {t('missions.currentStep')} {cs.current_step} / {totalSteps}
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F2EB] leading-tight mt-0.5">
                      {chainLoc?.title ?? cs.chain.title}
                    </h3>
                  </div>
                  <div className="font-mono text-xs text-right tabular-nums shrink-0">
                    <div className="text-[#FF8047] font-bold">+{cs.chain.reward_xp} XP</div>
                    <div className="text-[#EAB308] font-bold inline-flex items-center gap-1 mt-0.5">
                      <CurrencyIcon size={13} /> +{cs.chain.reward_currency}
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-[#9398A6]">{chainLoc?.desc ?? cs.chain.description}</p>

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
                    <div className="text-sm font-semibold text-[#F5F2EB]">
                      {translateRawEnglishTitle(cs.step_quest.title, target, cs.step_quest.category, lang)}
                    </div>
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
                      <Check className="w-4 h-4" /> {t('missions.chainCompleted')}
                    </span>
                  ) : !cs.started ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStartChain(cs.chain.key)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" fill="currentColor" />
                      {busy ? t('missions.starting') : t('missions.startChain')}
                    </button>
                  ) : (
                    <span className="text-xs font-mono text-[#FF8047]">{t('missions.activeTrial')}</span>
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
