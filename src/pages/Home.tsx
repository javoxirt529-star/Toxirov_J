import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Flame,
  Globe,
  Swords,
  CheckCircle2,
  Gift,
  Trophy,
  Target,
  Shield,
  Sparkles
} from 'lucide-react';
import type { Profile, Page } from '../App';
import { getLevelInfo, getRank, BOSSES, HERO_BACKDROP_URL, getBossArtworkUrl, getDifficulty } from '../levels';
import { fetchDailyMissions, fetchUserAchievements, type DailyMission } from '../lib/data';
import { ACHIEVEMENTS } from '../achievements';
import type { Wallet } from '../lib/wallet';
import { useT } from '../i18n';
import { claimDailyBonus } from '../lib/referral';
import { AvatarCircle } from '../components/AvatarCircle';
import { useToast } from '../components/Toast';

interface Props {
  profile: Profile;
  onNavigate: (p: Page) => void;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
}

export function Home({ profile, onNavigate, wallet, refresh }: Props) {
  const { t } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [achIds, setAchIds] = useState<string[]>([]);
  const [bonusBusy, setBonusBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const bonusAvailable = profile.last_bonus_date !== today;

  async function handleClaimBonus() {
    setBonusBusy(true);
    try {
      const res = await claimDailyBonus();
      toast(`+${res.reward} YADRO ${t('home.bonusToast')} ${res.streak} ${t('home.day')}`, 'success');
      await refresh();
    } catch (e) {
      const msg = (e as Error).message;
      if (msg.includes('already_claimed')) toast(t('home.bonusAlready'), 'error');
      else toast(msg, 'error');
    } finally {
      setBonusBusy(false);
    }
  }

  useEffect(() => {
    fetchDailyMissions().then(setMissions);
    fetchUserAchievements().then(setAchIds);
  }, [profile]);

  const nextBoss = BOSSES.find((b) => !profile.completed.includes(b.id) && info.level >= b.unlockLevel) ?? null;
  const bossDiff = nextBoss ? getDifficulty(nextBoss.difficulty) : null;

  return (
    <div className="space-y-5 sm:space-y-7">
      {/* Hero Arena Stage */}
      <section className="relative rounded-2xl overflow-hidden border border-white/[0.08] bg-[#111318] min-h-[250px] sm:min-h-[320px] flex items-end">
        <img
          src={HERO_BACKDROP_URL}
          alt="Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/78 to-[#09090B]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/92 via-transparent to-[#09090B]/25" />

        <div className="relative z-10 w-full p-4 sm:p-9 flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-7">
          <div className="max-w-xl min-w-0">
            {/* Player Anime Avatar + Level Row */}
            <div className="flex items-center gap-3 mb-3 sm:mb-4">
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                aria-label={t('avatar.change')}
                className="cursor-pointer focus:outline-none hover:scale-105 transition-transform shrink-0"
              >
                <AvatarCircle avatarId={profile.avatar_id} size="lg" selected />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-mono text-[#FF8047]">
                  <span className="whitespace-nowrap">{rank.tier}</span>
                  <span className="text-white/25">·</span>
                  <span className="whitespace-nowrap">
                    {info.level}
                    {t('home.levelSuffix')}
                  </span>
                </div>
                <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-[0.98] [text-wrap:balance]">
                  {t('home.greeting')}, {profile.full_name.split(' ')[0]}
                </h1>
              </div>
            </div>

            {/* XP Progress */}
            <div className="mt-4 max-w-md">
              <div className="flex items-baseline justify-between text-xs font-mono mb-1.5">
                <span className="text-[#C4C8D4] tabular-nums">
                  {info.current.toLocaleString()} / {info.needed.toLocaleString()} XP
                </span>
                <span className="text-[#FF8047] font-bold tabular-nums">{Math.round(info.progress)}%</span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.1] overflow-hidden">
                <div
                  className="h-full bg-[#FF5C1A] rounded-full transition-all duration-300"
                  style={{ width: `${info.progress}%` }}
                />
              </div>
            </div>

            {/* Clear Primary Actions */}
            <div className="mt-4 sm:mt-6 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onNavigate('battles')}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
              >
                <Swords className="w-4 h-4 shrink-0" />
                <span className="truncate">{t('home.startBattle')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('duels')}
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#1A2033]/95 hover:bg-[#242C45] border border-[#38BDF8]/40 text-[#E0F2FE] font-bold text-xs sm:text-sm uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="truncate">{t('home.findDuel')}</span>
              </button>

              {bonusAvailable ? (
                <button
                  type="button"
                  disabled={bonusBusy}
                  onClick={handleClaimBonus}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-[#1A1D26]/90 hover:bg-[#242834] border border-white/12 text-[#F5F2EB] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  <Gift className="w-4 h-4 text-[#EAB308] shrink-0" />
                  {t('home.claim')}
                </button>
              ) : (
                <span className="col-span-2 sm:col-span-1 inline-flex items-center justify-center sm:justify-start gap-2 px-3 py-2 text-xs font-medium text-[#22C55E]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {t('home.claimedToday')}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-4 pt-3 border-t border-white/[0.08] lg:border-t-0 lg:pt-0 lg:text-right shrink-0">
            <div className="flex items-center justify-between lg:block w-full lg:w-auto">
              <div className="text-xs font-mono text-[#9398A6]">{t('home.streak')}</div>
              <div className="font-display text-2xl sm:text-4xl font-extrabold text-[#F5F2EB] tabular-nums inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
                <Flame className="w-5 h-5 sm:w-6 sm:h-6 text-[#FF5C1A]" />
                {profile.streak} {t('home.day')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Simple 3-Step Quick Guide (makes the entire game instantly clear!) */}
      <section className="grid sm:grid-cols-3 gap-4">
        {[
          {
            page: 'battles' as Page,
            title: t('nav.battles'),
            desc: t('home.quickBossDesc'),
            Icon: Swords,
            accent: '#FF5C1A'
          },
          {
            page: 'duels' as Page,
            title: t('home.findDuel'),
            desc: t('home.quickDuelDesc'),
            Icon: Globe,
            accent: '#38BDF8'
          },
          {
            page: 'profile' as Page,
            title: t('avatar.change'),
            desc: t('home.quickAvatarDesc'),
            Icon: Sparkles,
            accent: '#EAB308'
          }
        ].map(({ page, title, desc, Icon, accent }) => (
          <button
            key={page}
            type="button"
            onClick={() => onNavigate(page)}
            className="group rounded-2xl bg-[#111318] hover:bg-[#171B24] border border-white/[0.08] hover:border-white/20 p-5 text-left flex items-start gap-4 transition-all cursor-pointer"
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: `${accent}18`,
                borderColor: `${accent}45`,
                color: accent
              }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-none flex items-center justify-between gap-2">
                <span className="truncate">{title}</span>
                <ChevronRight className="w-4 h-4 text-[#6E7382] group-hover:text-[#F5F2EB] shrink-0" />
              </div>
              <p className="text-xs text-[#9398A6] mt-1.5 leading-relaxed">{desc}</p>
            </div>
          </button>
        ))}
      </section>

      {/* 4-Column Stat Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-white/[0.08] rounded-xl bg-[#111318] divide-x divide-y lg:divide-y-0 divide-white/[0.07]">
        {[
          { label: t('home.xp'), value: profile.xp.toLocaleString(), accent: 'text-[#F5F2EB]' },
          { label: 'YADRO', value: (wallet?.balance ?? 0).toLocaleString(), accent: 'text-[#EAB308]' },
          { label: t('home.pushups'), value: profile.pushups.toLocaleString(), accent: 'text-[#F5F2EB]' },
          { label: t('home.bossWins'), value: `${profile.completed.length} / ${BOSSES.length}`, accent: 'text-[#FF8047]' }
        ].map((stat) => (
          <div key={stat.label} className="p-3.5 sm:p-6 min-w-0">
            <div className="text-[11px] sm:text-xs text-[#9398A6] font-medium mb-1 truncate">{stat.label}</div>
            <div className={`font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none whitespace-nowrap ${stat.accent}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </section>

      {/* Featured Next Boss Encounter + Daily Quests */}
      <section className="grid lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#111318] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col sm:flex-row">
          <div className="relative h-44 sm:h-auto sm:w-56 shrink-0 bg-[#171A22]">
            <img
              src={getBossArtworkUrl(nextBoss?.artKey ?? 'titan')}
              alt={nextBoss?.name ?? 'Ultimate Boss'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-[#111318]/40 via-transparent to-transparent" />
          </div>
          <div className="p-4 sm:p-6 flex flex-col justify-between flex-1 min-w-0">
            <div>
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-mono text-[#9398A6] mb-1.5">
                <span>{t('home.nextBoss')}</span>
                {bossDiff && (
                  <>
                    <span className="text-white/20">·</span>
                    <span style={{ color: bossDiff.color }}>{bossDiff.label}</span>
                  </>
                )}
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                {nextBoss ? nextBoss.name : t('home.legendComplete')}
              </h2>
              <p className="text-xs sm:text-sm text-[#9398A6] mt-2 leading-relaxed">
                {nextBoss ? nextBoss.lore : t('home.allBosses')}
              </p>

              {nextBoss && (
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-mono text-[#C4C8D4] tabular-nums">
                  <span>HP {nextBoss.hp}</span>
                  <span className="text-white/20">·</span>
                  <span>{nextBoss.timeLimit}s</span>
                  <span className="text-white/20">·</span>
                  <span className="text-[#FF8047]">+{nextBoss.xp} XP</span>
                  <span className="text-white/20">·</span>
                  <span className="text-[#EAB308]">+{nextBoss.reward} YADRO</span>
                </div>
              )}
            </div>

            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('battles')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-white/15 hover:border-[#FF5C1A] text-[#F5F2EB] hover:text-[#FF8047] text-sm font-semibold transition-colors cursor-pointer"
              >
                {nextBoss ? t('home.startBattle') : t('home.viewAll')}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Daily Quests Snapshot */}
        <div className="lg:col-span-5 bg-[#111318] border border-white/[0.08] rounded-xl p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <Target className="w-4 h-4 text-[#FF5C1A] shrink-0" />
              <h2 className="font-display text-lg sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-none truncate">
                {t('home.dailyMissions')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="text-[11px] sm:text-xs font-semibold text-[#9398A6] hover:text-[#F5F2EB] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t('home.viewAll')}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5 flex-1">
            {missions.slice(0, 3).map((m) => {
              const pct = m.target > 0 ? Math.min(100, (m.progress / m.target) * 100) : 0;
              return (
                <div key={m.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm gap-2">
                    <span className={`font-medium truncate ${m.done ? 'text-[#22C55E]' : 'text-[#F5F2EB]'}`}>
                      {m.label}
                    </span>
                    <span className="font-mono text-xs text-[#9398A6] tabular-nums shrink-0 whitespace-nowrap">
                      {m.progress}/{m.target}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${m.done ? 'bg-[#22C55E]' : 'bg-[#FF5C1A]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
            {missions.length === 0 && (
              <div className="text-sm text-[#6E7382] py-6">{t('home.loading')}</div>
            )}
          </div>
        </div>
      </section>

      {/* Achievements Preview Row */}
      <section className="bg-[#111318] border border-white/[0.08] rounded-xl p-4 sm:p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-[#EAB308] shrink-0" />
            <h2 className="font-display text-lg sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-none truncate">
              {t('home.achievements')}
            </h2>
            <span className="font-mono text-[11px] sm:text-xs text-[#9398A6] tabular-nums whitespace-nowrap shrink-0">
              {achIds.length}/{ACHIEVEMENTS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('achievements')}
            className="text-[11px] sm:text-xs font-semibold text-[#9398A6] hover:text-[#F5F2EB] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('home.viewAll')}
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
          {ACHIEVEMENTS.slice(0, 6).map((a) => {
            const unlocked = achIds.includes(a.id);
            return (
              <div
                key={a.id}
                className={`p-3 sm:p-4 rounded-xl border transition-colors min-w-0 ${
                  unlocked
                    ? 'bg-[#171A22] border-[#EAB308]/35 text-[#F5F2EB]'
                    : 'bg-[#0D0E12] border-white/[0.05] text-[#6E7382]'
                }`}
              >
                <Shield className={`w-4 h-4 sm:w-5 sm:h-5 mb-2 ${unlocked ? 'text-[#EAB308]' : 'text-[#4B505C]'}`} />
                <div className="text-xs sm:text-sm font-semibold leading-snug line-clamp-2">{a.title}</div>
                <div className="text-[10px] sm:text-[11px] font-mono mt-1 text-[#9398A6]">
                  {unlocked ? t('home.unlocked') : t('home.locked')}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
