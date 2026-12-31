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
  Sparkles,
  Zap,
  Link2,
  Clock
} from 'lucide-react';
import type { Profile, Page } from '../App';
import { getLevelInfo, BOSSES, HERO_BACKDROP_URL, getBossArtworkUrl, getDifficulty } from '../levels';
import { fetchDailyMissions, fetchUserAchievements, type DailyMission } from '../lib/data';
import { ACHIEVEMENTS, getAchievementSummary } from '../achievements';
import type { Wallet } from '../lib/wallet';
import { useT } from '../i18n';
import { claimDailyBonus } from '../lib/referral';
import { AvatarCircle } from '../components/AvatarCircle';
import { RankBadge } from '../components/RankBadge';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import {
  formatCountdown,
  getWeeklyRaidBoss,
  getWeeklyShieldAvailable,
  getWoundedBossDetails,
  loadYaradorStore
} from '../lib/yaradorBoss';
import { GAME_CONFIG } from '../lib/gameConfig';
import { getWeekendBonusBossStatus } from '../lib/viralFeatures';
import { SpecialArenaModal, type SpecialArenaMode } from '../components/SurvivalModeModal';
import { LinkChallengeModal } from '../components/LinkChallengeModal';

interface Props {
  profile: Profile;
  onNavigate: (p: Page) => void;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
  onStartRevenge?: (bossId: number) => void;
}

export function Home({ profile, onNavigate, wallet, refresh, onStartRevenge }: Props) {
  const { t } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const [missions, setMissions] = useState<DailyMission[]>([]);
  const [achIds, setAchIds] = useState<string[]>([]);
  const [bonusBusy, setBonusBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [specialMode, setSpecialMode] = useState<SpecialArenaMode | null>(null);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [selfChallenge, setSelfChallenge] = useState<{ reps: number; timeSec: number }>({ reps: 25, timeSec: 60 });
  const weekendBoss = getWeekendBonusBossStatus(nowMs);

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

  const wounded = getWoundedBossDetails(profile.id, nowMs);
  const yaradorStore = loadYaradorStore(profile.id, nowMs);
  const raidBoss = getWeeklyRaidBoss(nowMs);
  const shieldReady = getWeeklyShieldAvailable(profile.id, nowMs);

  useEffect(() => {
    if (!wounded) return;
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [wounded?.bossId, wounded?.expiresAt]);

  const raidPct =
    yaradorStore.raid.targetHp > 0
      ? Math.min(100, (yaradorStore.raid.totalDamage / yaradorStore.raid.targetHp) * 100)
      : 0;
  const raidDailyPct = Math.min(
    100,
    (yaradorStore.raid.playerDailyDamage / GAME_CONFIG.raidDailyContributionCap) * 100
  );

  const nextBoss = BOSSES.find((b) => !profile.completed.includes(b.id) && info.level >= b.unlockLevel) ?? null;
  const heroBoss = wounded ? wounded.boss : nextBoss;
  const heroBossDiff = heroBoss ? getDifficulty(heroBoss.difficulty) : null;
  const heroBossHpCurrent = wounded ? wounded.remainingHp : (nextBoss?.hp ?? 0);
  const heroBossHpMax = wounded ? wounded.originalHp : (nextBoss?.hp ?? 1);
  const heroBossHpPct = heroBossHpMax > 0 ? Math.max(wounded ? 4 : 0, Math.min(100, (heroBossHpCurrent / heroBossHpMax) * 100)) : 0;

  const xpRemaining = Math.max(0, info.needed - info.current);
  const spotlightMission = missions.find((m) => !m.done) ?? missions[0] ?? null;
  const spotlightMissionPct =
    spotlightMission && spotlightMission.target > 0
      ? Math.min(100, (spotlightMission.progress / spotlightMission.target) * 100)
      : 0;

  const achSummary = getAchievementSummary(profile, achIds);

  const handlePrimaryFight = () => {
    if (wounded && onStartRevenge) {
      onStartRevenge(wounded.bossId);
    } else {
      onNavigate('battles');
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 overflow-x-clip">
      {/* FIRST SCREEN: Hero Arena Stage + Live Boss HP + Primary CTA */}
      <section className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#111318]">
        <img
          src={HERO_BACKDROP_URL}
          alt="Pushup Legends Arena"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/82 to-[#09090B]/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/35 to-[#09090B]/30" />

        <div className="relative z-10 p-4 sm:p-6 lg:p-8 space-y-5">
          {/* Top Row: Player Greeting + Actions & Featured Current/Wounded Boss Card */}
          <div className="grid lg:grid-cols-12 gap-5 lg:gap-6 items-center">
            {/* Left: Greeting, Big CTA, Secondary Action */}
            <div className="lg:col-span-7 min-w-0 space-y-4">
              <div className="flex items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => onNavigate('profile')}
                  aria-label={t('avatar.change')}
                  className="cursor-pointer focus:outline-none hover:scale-105 transition-transform shrink-0"
                >
                  <AvatarCircle
                    avatarId={profile.avatar_id}
                    size="lg"
                    selected
                    streakDays={Math.max(profile.streak, profile.best_streak)}
                  />
                </button>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-[0.18em] text-[#9CA3AF]">
                    {t('home.greeting')},
                  </div>
                  <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-[0.95] break-words">
                    {profile.full_name.trim().split(/\s+/)[0] || profile.username}
                  </h1>
                </div>
              </div>

              <RankBadge
                level={info.level}
                variant="compact"
                onClick={() => onNavigate('profile')}
              />

              {/* Big Prominent Primary CTA + Secondary Actions */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={handlePrimaryFight}
                  className={`min-h-[56px] inline-flex items-center justify-center gap-2.5 px-6 sm:px-8 py-3.5 rounded-xl font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wider transition-transform active:scale-[0.98] cursor-pointer shadow-xl ${
                    wounded
                      ? 'bg-[#EF4444] hover:bg-[#DC2626] text-[#F5F2EB] shadow-[#EF4444]/25'
                      : 'bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] shadow-[#FF5C1A]/25'
                  }`}
                >
                  <Swords className="w-6 h-6 shrink-0" />
                  <span className="whitespace-nowrap">
                    {wounded ? t('yarador.finishHim') : t('home.startBattle')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('duels')}
                  className="min-h-[52px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#161B29]/95 hover:bg-[#1E2538] border border-[#38BDF8]/40 text-[#E0F2FE] font-bold text-xs sm:text-sm uppercase tracking-wider transition-transform active:scale-[0.98] cursor-pointer"
                >
                  <Globe className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  <span className="whitespace-nowrap">{t('home.findDuel')}</span>
                </button>

                {bonusAvailable ? (
                  <button
                    type="button"
                    disabled={bonusBusy}
                    onClick={handleClaimBonus}
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A160D]/95 hover:bg-[#261F10] border border-[#EAB308]/45 text-[#FDE047] text-xs sm:text-sm font-bold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    <Gift className="w-4 h-4 text-[#EAB308] shrink-0" />
                    <span className="whitespace-nowrap">{t('home.claim')}</span>
                  </button>
                ) : (
                  <span className="min-h-[40px] inline-flex items-center justify-center sm:justify-start gap-1.5 px-2 text-xs font-medium text-[#4ADE80]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{t('home.claimedToday')}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Right: Current OR Wounded Boss Card WITH LIVE HP BAR */}
            <div className="lg:col-span-5 min-w-0">
              <div
                onClick={handlePrimaryFight}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlePrimaryFight(); } }}
                className={`group rounded-2xl overflow-hidden border bg-[#0D0E12]/90 backdrop-blur-sm transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer ${
                  wounded ? 'border-[#EF4444]/65 shadow-lg shadow-[#EF4444]/15' : 'border-[#FF5C1A]/40 shadow-lg shadow-black/40'
                }`}
              >
                <div className="p-3.5 sm:p-4 flex items-center gap-3.5">
                  <div className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border-2 shrink-0 bg-[#111318] ${wounded ? 'border-[#EF4444]' : 'border-[#FF5C1A]/60'}`}>
                    <img
                      src={getBossArtworkUrl(heroBoss?.artKey ?? 'titan')}
                      alt={heroBoss?.name ?? t('home.legendComplete')}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                    />
                    <span
                      className={`absolute bottom-0 inset-x-0 font-mono text-[9px] font-extrabold uppercase text-center leading-tight py-0.5 ${
                        wounded ? 'bg-[#EF4444] text-[#09090B]' : 'bg-[#FF5C1A] text-[#09090B]'
                      }`}
                    >
                      {wounded ? t('yarador.badge') : t('home.readyToFight')}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                      <span className={wounded ? 'text-[#FCA5A5] font-bold uppercase' : 'text-[#FF8047] font-bold uppercase'}>
                        {wounded ? t('yarador.revengeMode') : t('home.currentBoss')}
                      </span>
                      {heroBossDiff && (
                        <>
                          <span className="text-white/20">·</span>
                          <span style={{ color: heroBossDiff.color }}>{heroBossDiff.label}</span>
                        </>
                      )}
                    </div>

                    <div className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
                      {heroBoss ? heroBoss.name : t('home.legendComplete')}
                    </div>

                    {/* Boss HP Bar */}
                    {heroBoss && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="text-[#9398A6]">{t('home.bossHp')}</span>
                          <span className={wounded ? 'text-[#FCA5A5] font-bold' : 'text-[#F5F2EB] font-bold'}>
                            {heroBossHpCurrent.toLocaleString()} / {heroBossHpMax.toLocaleString()} HP
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-white/[0.08] border border-white/[0.06] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              wounded
                                ? 'bg-gradient-to-r from-[#EF4444] to-[#FF5C1A]'
                                : 'bg-gradient-to-r from-[#FF5C1A] to-[#EAB308]'
                            }`}
                            style={{ width: `${heroBossHpPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Timer or Rewards line */}
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums">
                      {wounded ? (
                        <span className="text-[#FDE047]">
                          {wounded.restInSec > 0
                            ? `${t('yarador.restTimer')}: ${formatCountdown(wounded.restInSec)}`
                            : `${t('yarador.expiresIn')}: ${formatCountdown(wounded.expiresInSec)}`}
                        </span>
                      ) : heroBoss ? (
                        <>
                          <span className="text-[#FF8047]">+{heroBoss.xp.toLocaleString()} XP</span>
                          <span className="text-white/20">·</span>
                          <span className="inline-flex items-center gap-1 text-[#EAB308] font-bold">
                            <CurrencyIcon size={12} />+{heroBoss.reward} YADRO
                          </span>
                        </>
                      ) : (
                        <span className="text-[#4ADE80]">{t('home.allBosses')}</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* First-Viewport Pulse Strip: Workout Streak · Next Reward Distance · Daily Mission */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 sm:gap-3 pt-1">
            {/* 1. Workout Streak */}
            <button
              type="button"
              onClick={() => onNavigate('dailyrewards')}
              className="rounded-xl bg-[#0D0E12]/88 hover:bg-[#151821] border border-white/[0.08] p-3.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/35 flex items-center justify-center text-[#FF5C1A] shrink-0">
                  <Flame className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-[#9398A6] truncate">{t('home.streak')}</div>
                  <div className="font-display text-2xl font-extrabold text-[#F5F2EB] leading-none tabular-nums whitespace-nowrap">
                    {profile.streak} {t('home.day')}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[10px] font-mono text-[#9398A6]">{t('home.loginStreak')}</div>
                <div className="font-mono text-xs font-bold text-[#EAB308] tabular-nums whitespace-nowrap">
                  {profile.bonus_streak} {t('home.day')}
                </div>
              </div>
            </button>

            {/* 2. Distance to Next Reward / Level */}
            <div className="rounded-xl bg-[#0D0E12]/88 border border-white/[0.08] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="inline-flex items-center gap-1.5 text-[#EAB308] font-bold truncate">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  {t('home.toNextLevel')}
                </span>
                <span className="text-[#F5F2EB] font-bold tabular-nums shrink-0 whitespace-nowrap">
                  {xpRemaining.toLocaleString()} XP
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF5C1A] to-[#EAB308] rounded-full transition-all duration-300"
                  style={{ width: `${info.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-[#9398A6] tabular-nums">
                <span className="truncate">
                  {t('home.nextReward')}: LVL {info.level + 1}
                </span>
                <span className="text-[#FF8047] font-bold shrink-0">{Math.round(info.progress)}%</span>
              </div>
            </div>

            {/* 3. Active Daily Mission */}
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="rounded-xl bg-[#0D0E12]/88 hover:bg-[#151821] border border-white/[0.08] p-3.5 text-left space-y-2 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="inline-flex items-center gap-1.5 text-[#FF8047] font-bold truncate">
                  <Target className="w-3.5 h-3.5 shrink-0" />
                  {t('home.todayMission')}
                </span>
                <span className="text-[#C4C8D4] tabular-nums shrink-0 whitespace-nowrap">
                  {spotlightMission ? `${spotlightMission.progress}/${spotlightMission.target}` : '—'}
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    spotlightMission?.done ? 'bg-[#22C55E]' : 'bg-[#FF5C1A]'
                  }`}
                  style={{ width: `${spotlightMissionPct}%` }}
                />
              </div>
              <div className="text-xs font-medium text-[#E5E7EB] truncate">
                {spotlightMission
                  ? spotlightMission.done
                    ? t('home.allMissionsDone')
                    : spotlightMission.label
                  : t('home.loading')}
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* 4-Column Stat Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border border-white/[0.08] rounded-xl bg-[#111318] divide-x divide-y lg:divide-y-0 divide-white/[0.07]">
        {[
          { label: t('home.xp'), value: profile.xp.toLocaleString(), accent: 'text-[#F5F2EB]' },
          { label: 'YADRO', value: (wallet?.balance ?? 0).toLocaleString(), accent: 'text-[#EAB308]' },
          { label: t('home.pushups'), value: profile.pushups.toLocaleString(), accent: 'text-[#F5F2EB]' },
          { label: t('home.bossWins'), value: `${profile.completed.length} / ${BOSSES.length}`, accent: 'text-[#FF8047]' }
        ].map((stat) => (
          <div key={stat.label} className="p-3.5 sm:p-5 min-w-0">
            <div className="text-[11px] sm:text-xs text-[#9398A6] font-medium mb-1 truncate">{stat.label}</div>
            <div className={`font-display text-2xl sm:text-4xl font-bold tabular-nums leading-none whitespace-nowrap ${stat.accent}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </section>

      {/* #8 Survival Wave · #9 Weekend 2× Secret Boss · #6 Link Challenge Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setSpecialMode('survival')}
          className="rounded-xl bg-[#111318] hover:bg-[#171B26] border border-[#38BDF8]/35 p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/40 flex items-center justify-center text-[#38BDF8] shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-bold uppercase text-[#7DD3FC]">
              {t('viral.survivalBadge')}
            </div>
            <div className="font-display text-xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate">
              {t('viral.survivalTitle')}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#6E7382] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (weekendBoss.active) {
              setSpecialMode('weekend');
            } else {
              toast(
                `${t('viral.weekendNextPrefix')} ${formatCountdown(weekendBoss.startsInSec)}`,
                'success'
              );
            }
          }}
          className={`rounded-xl border p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer ${
            weekendBoss.active
              ? 'bg-[#1D160B] hover:bg-[#261D0D] border-[#EAB308]/65'
              : 'bg-[#111318] hover:bg-[#171B26] border-[#EAB308]/25'
          }`}
        >
          <div className="w-11 h-11 rounded-xl bg-[#EAB308]/15 border border-[#EAB308]/45 flex items-center justify-center text-[#FDE047] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-bold uppercase text-[#FDE047]">
              {weekendBoss.active
                ? `${t('viral.weekendLiveBadge')} · ${formatCountdown(weekendBoss.remainingSec)}`
                : `${t('viral.weekendSchedule')} · ${formatCountdown(weekendBoss.startsInSec)}`}
            </div>
            <div className="font-display text-xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate">
              {weekendBoss.bossName}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#6E7382] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setChallengeOpen(true)}
          className="rounded-xl bg-[#111318] hover:bg-[#171B26] border border-[#FF5C1A]/35 p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/40 flex items-center justify-center text-[#FF8047] shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[10px] font-bold uppercase text-[#FF8047]">
              {t('viral.challengeBadge')}
            </div>
            <div className="font-display text-xl font-extrabold uppercase text-[#F5F2EB] leading-tight truncate">
              {t('viral.challengeFriendBtn')}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#6E7382] shrink-0" />
        </button>
      </section>

      {/* Weekly Raid & Streak Shield Row */}
      <section className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <img
            src={getBossArtworkUrl(raidBoss.artKey)}
            alt={raidBoss.name}
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover object-top border border-[#FF5C1A]/45 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="text-[#FF8047] font-bold uppercase">{t('yarador.raidTitle')}</span>
              <span className="text-white/20">·</span>
              <span className="text-[#9398A6]">{yaradorStore.raid.weekKey}</span>
            </div>
            <div className="font-display text-xl sm:text-2xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
              {raidBoss.name}
            </div>
            <div className="max-w-md space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#C4C8D4] gap-2">
                <span className="truncate">{t('yarador.raidWeekLabel')}: {yaradorStore.raid.playerWeeklyDamage.toLocaleString()}</span>
                <span className="shrink-0 whitespace-nowrap">{yaradorStore.raid.totalDamage.toLocaleString()} / {yaradorStore.raid.targetHp.toLocaleString()} HP</span>
              </div>
              <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FF5C1A] to-[#FDE047] rounded-full transition-all duration-300"
                  style={{ width: `${Math.max(2, raidPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] pt-3 lg:pt-0 lg:pl-5">
          <div className="min-w-[140px]">
            <div className="text-[11px] font-mono text-[#9398A6]">{t('yarador.raidDailyCap')}</div>
            <div className="font-mono text-sm font-bold text-[#F5F2EB] tabular-nums">
              {yaradorStore.raid.playerDailyDamage} / {GAME_CONFIG.raidDailyContributionCap}
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden mt-1">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  raidDailyPct >= 100 ? 'bg-[#22C55E]' : 'bg-[#38BDF8]'
                }`}
                style={{ width: `${raidDailyPct}%` }}
              />
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-mono font-bold whitespace-nowrap ${
              shieldReady
                ? 'bg-[#0F241A] border-[#22C55E]/40 text-[#4ADE80]'
                : 'bg-[#171921] border-white/10 text-[#9398A6]'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>{shieldReady ? `${t('yarador.shieldActive')} (1/1)` : `${t('yarador.shieldUsed')} (0/1)`}</span>
          </div>
        </div>
      </section>

      {/* Quick Paths + Daily Missions List */}
      <section className="grid lg:grid-cols-12 gap-4 sm:gap-6 items-stretch">
        <div className="lg:col-span-6 grid sm:grid-cols-3 lg:grid-cols-1 gap-3">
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
              className="group rounded-xl bg-[#111318] hover:bg-[#171B24] border border-white/[0.08] hover:border-white/20 p-4 text-left flex items-center gap-3.5 transition-colors cursor-pointer"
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
                <div className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-tight flex items-center justify-between gap-2">
                  <span className="truncate">{title}</span>
                  <ChevronRight className="w-4 h-4 text-[#6E7382] group-hover:text-[#F5F2EB] shrink-0" />
                </div>
                <p className="text-xs text-[#9398A6] mt-0.5 leading-snug">{desc}</p>
              </div>
            </button>
          ))}
        </div>

        {/* Daily Quests Full Snapshot */}
        <div className="lg:col-span-6 bg-[#111318] border border-white/[0.08] rounded-xl p-4 sm:p-6 flex flex-col">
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
              {achSummary.unlockedCount}/{achSummary.totalCount}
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
            const unlocked = achSummary.unlockedIds.includes(a.id);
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
                <div className="text-xs sm:text-sm font-semibold leading-snug">{a.title}</div>
                <div className="text-[11px] font-mono mt-1 text-[#9398A6]">
                  {unlocked ? t('home.unlocked') : t('home.locked')}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {specialMode && (
        <SpecialArenaModal
          mode={specialMode}
          profile={profile}
          refresh={refresh}
          onCurrencyGain={() => {}}
          challengeTargetReps={selfChallenge.reps}
          challengeTimeSec={selfChallenge.timeSec}
          challengeCreator={profile.username}
          onClose={() => setSpecialMode(null)}
        />
      )}

      {challengeOpen && (
        <LinkChallengeModal
          profile={profile}
          onClose={() => setChallengeOpen(false)}
          onStartSelf={(reps, timeSec) => {
            setSelfChallenge({ reps, timeSec });
            setSpecialMode('challenge');
          }}
        />
      )}
    </div>
  );
}
