import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Trophy,
  Flame,
  RotateCw,
  Swords,
  Lock,
  CheckCircle2,
  Crown,
  Zap,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Gift,
  Star,
  Share2,
  Ghost
} from 'lucide-react';
import type { Profile } from '../App';
import {
  BOSSES,
  REALMS,
  getBoss,
  getBossesInRealm,
  getLevelInfo,
  getDifficulty,
  getBossArtworkUrl,
  getRealm,
  isBossUnlocked,
  isRealmUnlocked,
  type ArenaRealm,
  type Boss,
  type RealmId
} from '../levels';
import { Camera } from '../Camera';
import { recordRep, type RepResult } from '../lib/offline';
import { mutateDemo, pushDemoLedger, resetDemoBossSession, awardDemoDefeatXp } from '../lib/demoStore';
import { useToast } from '../components/Toast';
import { supabase, configured } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';
import { playBossWin, playCrit, playLevelUp, playRage } from '../lib/sound';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { AvatarCircle } from '../components/AvatarCircle';
import { DropOpeningModal } from '../components/DropOpeningModal';
import { VictoryShareModal } from '../components/VictoryShareModal';
import { useT } from '../i18n';
import {
  claimFreeRealmDrop,
  getRealmDropChest,
  isDemoRealmDropClaimed,
  type DropOpenResult
} from '../lib/drops';
import {
  computeBossStars,
  computeRevengeTimeLimit,
  formatCountdown,
  getAllBossStars,
  getRepDamage,
  getShadowRepsAt,
  getShadowTimeline,
  getWeekKey,
  getWoundedBossDetails,
  recordBossDefeat,
  recordBossVictory,
  recordRaidDamage,
  type RepQuality,
  type WoundedBossState
} from '../lib/yaradorBoss';
import { GAME_CONFIG } from '../lib/gameConfig';
import { playCoachCue } from '../lib/coachAudio';
import { recordActivitySession } from '../lib/viralFeatures';

type Phase = 'loading' | 'fighting' | 'won' | 'lost';

interface FloatPop {
  id: number;
  label: string;
  crit: boolean;
  left: number;
}

interface Props {
  profile: Profile;
  isAdmin: boolean;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
  initialBossId?: number | null;
  onClearInitialBoss?: () => void;
}

export function Battles({ profile, isAdmin, refresh, onCurrencyGain, initialBossId, onClearInitialBoss }: Props) {
  const { t } = useT();
  const info = getLevelInfo(profile.xp);

  // Pick initial realm = highest unlocked realm that still has unbeaten bosses
  const defaultRealmId = useMemo<RealmId>(() => {
    for (const r of REALMS) {
      if (!isRealmUnlocked(r, info.level, profile.completed)) break;
      const hasUnbeaten = r.bossIds.some((id) => !profile.completed.includes(id));
      if (hasUnbeaten) return r.id;
    }
    return 1;
  }, [info.level, profile.completed]);

  const [activeRealmId, setActiveRealmId] = useState<RealmId>(defaultRealmId);
  const [selected, setSelected] = useState<Boss | null>(null);
  const [focusedBossId, setFocusedBossId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const realmStripRef = useRef<HTMLDivElement | null>(null);

  // 1-tap revenge launch from Home
  useEffect(() => {
    if (!initialBossId) return;
    const target = getBoss(initialBossId);
    if (target) {
      setActiveRealmId(target.realmId);
      setFocusedBossId(target.id);
      setSelected(target);
    }
    onClearInitialBoss?.();
  }, [initialBossId, onClearInitialBoss]);

  const allStars = useMemo(() => getAllBossStars(profile.id), [profile.id, selected, profile.completed]);
  const wounded = getWoundedBossDetails(profile.id, nowMs);

  useEffect(() => {
    if (selected || !wounded) return;
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [selected, wounded?.bossId, wounded?.expiresAt]);

  const activeRealm = getRealm(activeRealmId);
  const realmBosses = useMemo(() => getBossesInRealm(activeRealmId), [activeRealmId]);

  const goToRealm = (id: RealmId) => {
    setActiveRealmId(id);
    setFocusedBossId(null);
  };
  const goPrevRealm = () => {
    if (activeRealmId > 1) goToRealm((activeRealmId - 1) as RealmId);
  };
  const goNextRealm = () => {
    if (activeRealmId < REALMS.length) goToRealm((activeRealmId + 1) as RealmId);
  };

  // Auto-scroll active realm tab into view
  useEffect(() => {
    const strip = realmStripRef.current;
    if (!strip) return;
    const el = strip.querySelector<HTMLButtonElement>(`[data-realm-id="${activeRealmId}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeRealmId]);

  // Keyboard ArrowLeft / ArrowRight map navigation
  useEffect(() => {
    if (selected) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft' && activeRealmId > 1) {
        goToRealm((activeRealmId - 1) as RealmId);
      } else if (e.key === 'ArrowRight' && activeRealmId < REALMS.length) {
        goToRealm((activeRealmId + 1) as RealmId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, activeRealmId]);

  const nextTargetBoss = useMemo(() => {
    return (
      realmBosses.find((b) => isBossUnlocked(b, info.level, profile.completed) && !profile.completed.includes(b.id)) ??
      realmBosses[realmBosses.length - 1]
    );
  }, [realmBosses, info.level, profile.completed]);

  const focusedBoss = useMemo(() => {
    const found = realmBosses.find((b) => b.id === focusedBossId);
    return found ?? nextTargetBoss;
  }, [realmBosses, focusedBossId, nextTargetBoss]);

  if (selected) {
    return (
      <Arena
        boss={selected}
        profile={profile}
        isAdmin={isAdmin}
        refresh={refresh}
        onCurrencyGain={onCurrencyGain}
        onBack={() => setSelected(null)}
        onSelectNext={(nextBoss) => {
          setActiveRealmId(nextBoss.realmId);
          setFocusedBossId(nextBoss.id);
          setSelected(nextBoss);
        }}
      />
    );
  }

  const totalDefeated = profile.completed.length;
  const realmUnlocked = isRealmUnlocked(activeRealm, info.level, profile.completed);
  const realmDefeated = realmBosses.filter((b) => profile.completed.includes(b.id)).length;
  const focusedUnlocked = isBossUnlocked(focusedBoss, info.level, profile.completed);
  const focusedDone = profile.completed.includes(focusedBoss.id);
  const focusedDiff = getDifficulty(focusedBoss.difficulty);
  const focusedStars = allStars[focusedBoss.id] ?? 0;
  const focusedWounded = wounded && wounded.bossId === focusedBoss.id && !focusedDone ? wounded : null;

  // Build SVG path polyline through all 10 stage nodes
  const mapPathD = realmBosses
    .map((b, i) => `${i === 0 ? 'M' : 'L'} ${b.mapX} ${b.mapY}`)
    .join(' ');

  // Completed segment length
  let completedUpToIdx = -1;
  for (let i = 0; i < realmBosses.length; i++) {
    if (profile.completed.includes(realmBosses[i].id)) completedUpToIdx = i;
  }
  const unlockedPathD =
    completedUpToIdx >= 0
      ? realmBosses
          .slice(0, Math.min(realmBosses.length, completedUpToIdx + 2))
          .map((b, i) => `${i === 0 ? 'M' : 'L'} ${b.mapX} ${b.mapY}`)
          .join(' ')
      : '';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 min-w-0">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none break-words">
            {t('battles.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 font-mono tabular-nums break-words">
            {REALMS.length} {t('battles.maps')} · {totalDefeated} / {BOSSES.length} {t('battles.defeated')} · LVL {info.level}
          </p>
        </div>

        {/* Controls: Prev/Next Map Switch */}
        <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08]">
            <button
              type="button"
              onClick={goPrevRealm}
              disabled={activeRealmId <= 1}
              aria-label={t('battles.prevMap')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#F5F2EB] hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span className="hidden sm:inline">{t('battles.prevMap')}</span>
            </button>
            <span className="px-2 font-mono text-xs font-bold text-[#C4C8D4] tabular-nums">
              {activeRealmId}/{REALMS.length}
            </span>
            <button
              type="button"
              onClick={goNextRealm}
              disabled={activeRealmId >= REALMS.length}
              aria-label={t('battles.nextMap')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#F5F2EB] hover:bg-white/[0.06] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline">{t('battles.nextMap')}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* 10 Realm Map Selector Strip (horizontal scrollable) */}
      <div
        ref={realmStripRef}
        className="flex flex-row gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1"
      >
        {REALMS.map((realm: ArenaRealm) => {
          const unlocked = isRealmUnlocked(realm, info.level, profile.completed);
          const doneCount = realm.bossIds.filter((id) => profile.completed.includes(id)).length;
          const pct = Math.round((doneCount / realm.bossIds.length) * 100);
          const isActive = realm.id === activeRealmId;
          return (
            <button
              key={realm.id}
              data-realm-id={realm.id}
              type="button"
              onClick={() => goToRealm(realm.id)}
              className={`snap-start shrink-0 w-[205px] sm:w-[250px] group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                isActive
                  ? 'border-white/40 bg-[#171A22] ring-1'
                  : unlocked
                  ? 'border-white/[0.08] bg-[#111318] hover:border-white/25'
                  : 'border-white/[0.05] bg-[#0D0E12] opacity-75 hover:opacity-95'
              }`}
              style={isActive ? { borderColor: realm.accent, boxShadow: `0 0 24px -8px ${realm.glow}` } : undefined}
            >
              <img
                src={realm.mapUrl}
                alt={realm.name}
                style={unlocked && realm.mapFilter ? { filter: realm.mapFilter } : undefined}
                className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${
                  unlocked ? 'opacity-35 group-hover:scale-105' : 'opacity-15 grayscale'
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#09090B]/95 via-[#09090B]/70 to-[#09090B]/40" />

              <div className="relative z-10 p-4 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-black/60 border border-white/10"
                    style={{ color: unlocked ? realm.accent : '#6E7382' }}
                  >
                    {realm.id}-Xarita · {realm.rangeLabel}
                  </span>
                  {unlocked ? (
                    doneCount === 10 ? (
                      <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
                    ) : (
                      <span className="font-mono text-xs font-bold text-[#F5F2EB] tabular-nums">{doneCount}/10</span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#9398A6]">
                      <Lock className="w-3 h-3" />
                      LVL {realm.unlockLevel}
                    </span>
                  )}
                </div>

                <div>
                  <div className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
                    {realm.name}
                  </div>
                  <div className="text-[11px] text-[#B4B9C6] mt-1 line-clamp-1">{realm.subtitle}</div>
                </div>

                <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden mt-1">
                  <div
                    className="h-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: unlocked ? realm.accent : '#52525B' }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Interactive Winding Campaign Map */}
      <div className="space-y-4">
        {/* Interactive Campaign Map Canvas */}
        <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#0B0C10] aspect-[4/3] sm:aspect-[16/9] lg:aspect-[21/10] min-h-[260px] sm:min-h-[340px]">
          <img
            src={activeRealm.mapUrl}
            alt={activeRealm.name}
            style={realmUnlocked && activeRealm.mapFilter ? { filter: activeRealm.mapFilter } : undefined}
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-500 ${
              realmUnlocked ? 'brightness-[0.82]' : 'grayscale brightness-[0.35]'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-transparent to-[#09090B]/55" />

          {/* Top Left Realm Title Stamp */}
          <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 pointer-events-none max-w-[calc(100%-24px)]">
            <div
              className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.14em] sm:tracking-[0.2em] truncate"
              style={{ color: activeRealm.accent }}
            >
              {activeRealm.id}-Xarita ({activeRealm.rangeLabel}) · {realmDefeated}/10
            </div>
            <div className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none drop-shadow-lg truncate">
              {activeRealm.name}
            </div>
          </div>

            {/* Floating Left / Right Map Navigation Buttons */}
            {activeRealmId > 1 && (
              <button
                type="button"
                onClick={goPrevRealm}
                aria-label="Oldingi xaritaga o‘tish"
                className="absolute left-1.5 sm:left-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#09090B]/85 hover:bg-[#09090B] border border-white/20 hover:border-white/50 text-[#F5F2EB] flex items-center justify-center shadow-2xl backdrop-blur-sm transition-all hover:scale-105 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}
            {activeRealmId < REALMS.length && (
              <button
                type="button"
                onClick={goNextRealm}
                aria-label="Keyingi xaritaga o‘tish"
                className="absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 z-40 w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#09090B]/85 hover:bg-[#09090B] border border-white/20 hover:border-white/50 text-[#F5F2EB] flex items-center justify-center shadow-2xl backdrop-blur-sm transition-all hover:scale-105 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}

            {/* Winding Route SVG */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
            >
              {/* Base dashed trail */}
              <path
                d={mapPathD}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="0.65"
                strokeDasharray="1.6 1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Lit conquered trail */}
              {unlockedPathD && realmUnlocked && (
                <path
                  d={unlockedPathD}
                  fill="none"
                  stroke={activeRealm.accent}
                  strokeWidth="0.95"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: `drop-shadow(0 0 2px ${activeRealm.accent})` }}
                />
              )}
            </svg>

            {/* 10 Interactive Stage Portrait Nodes */}
            {realmBosses.map((boss) => {
              const unlocked = isBossUnlocked(boss, info.level, profile.completed);
              const done = profile.completed.includes(boss.id);
              const isSelected = focusedBoss.id === boss.id;
              const isWoundedNode = Boolean(wounded && wounded.bossId === boss.id && !done);
              const nodeStars = allStars[boss.id] ?? 0;
              const isNext = unlocked && !done && nextTargetBoss.id === boss.id;
              const sizeCls = boss.isRealmBoss
                ? 'w-11 h-11 sm:w-14 sm:h-14 md:w-[70px] md:h-[70px]'
                : 'w-9 h-9 sm:w-12 sm:h-12 md:w-14 md:h-14';

              return (
                <button
                  key={boss.id}
                  type="button"
                  onClick={() => setFocusedBossId(boss.id)}
                  style={{
                    left: `${boss.mapX}%`,
                    top: `${boss.mapY}%`,
                    borderColor: isSelected
                      ? '#FFFFFF'
                      : isWoundedNode
                      ? '#EF4444'
                      : done
                      ? '#22C55E'
                      : boss.isRealmBoss && unlocked
                      ? '#EAB308'
                      : unlocked
                      ? activeRealm.accent
                      : 'rgba(255,255,255,0.22)'
                  }}
                  aria-label={`${boss.stage}-bosqich: ${boss.name}`}
                  className={`absolute z-20 -translate-x-1/2 -translate-y-1/2 group cursor-pointer transition-transform duration-200 ${
                    isSelected ? 'scale-115 z-30' : 'hover:scale-110'
                  }`}
                >
                  {/* Pulsing Beacon for Next Unbeaten or Wounded Boss */}
                  {(isNext || isWoundedNode) && (
                    <span
                      className="absolute inset-0 rounded-full animate-node-beacon pointer-events-none"
                      style={{ border: `2px solid ${isWoundedNode ? '#EF4444' : activeRealm.accent}` }}
                    />
                  )}

                  <div
                    className={`${sizeCls} relative rounded-full overflow-hidden border-[3px] bg-[#09090B] shadow-2xl`}
                    style={{
                      borderColor: isSelected
                        ? '#FDE047'
                        : isWoundedNode
                        ? '#EF4444'
                        : done
                        ? '#22C55E'
                        : boss.isRealmBoss && unlocked
                        ? '#EAB308'
                        : unlocked
                        ? activeRealm.accent
                        : 'rgba(255,255,255,0.2)'
                    }}
                  >
                    <img
                      src={getBossArtworkUrl(boss.artKey)}
                      alt={boss.name}
                      className={`w-full h-full object-cover object-top ${unlocked ? '' : 'grayscale brightness-[0.38]'}`}
                    />
                    {!unlocked && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60">
                        <Lock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#FDE047]" />
                      </div>
                    )}
                    {isWoundedNode && wounded && (
                      <div className="absolute bottom-0 inset-x-0 bg-[#EF4444] text-[#09090B] font-mono text-[8px] font-extrabold text-center leading-tight py-0.5 tabular-nums">
                        {wounded.remainingHp} HP
                      </div>
                    )}
                  </div>

                  {/* Stage Number / Check Badge */}
                  <span
                    className={`absolute -bottom-1.5 -right-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold border border-[#09090B] shadow ${
                      isWoundedNode
                        ? 'bg-[#EF4444] text-[#F5F2EB]'
                        : done
                        ? 'bg-[#22C55E] text-[#09090B]'
                        : boss.isRealmBoss
                        ? 'bg-[#EAB308] text-[#09090B]'
                        : unlocked
                        ? 'bg-[#F5F2EB] text-[#09090B]'
                        : 'bg-[#272B36] text-[#9398A6]'
                    }`}
                  >
                    {done ? '✓' : boss.isRealmBoss ? <Crown className="w-3 h-3" /> : boss.stage}
                  </span>

                  {/* Gold stars strip under defeated bosses */}
                  {done && nodeStars > 0 && (
                    <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 -bottom-4 flex items-center gap-0.5 px-1 rounded bg-[#09090B]/90">
                      {[1, 2, 3].map((i) => (
                        <Star
                          key={i}
                          className={`w-2.5 h-2.5 ${i <= nodeStars ? 'text-[#FDE047] fill-[#FDE047]' : 'text-white/20'}`}
                        />
                      ))}
                    </span>
                  )}

                  {/* Tiny hover/selected name tag on desktop */}
                  <span
                    className={`hidden sm:block pointer-events-none absolute left-1/2 -translate-x-1/2 -top-6 whitespace-nowrap px-2 py-0.5 rounded bg-[#09090B]/90 border border-white/10 font-mono text-[9px] font-bold uppercase tracking-wide text-[#F5F2EB] transition-opacity ${
                      isSelected || isNext || isWoundedNode ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    {boss.name}
                  </span>
                </button>
              );
            })}

            {/* Locked Realm Overlay Notice */}
            {!realmUnlocked && (
              <div className="absolute inset-x-4 bottom-4 z-30 flex items-center justify-center">
                <div className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#09090B]/90 border border-white/15 text-xs font-medium text-[#E5E7EB] backdrop-blur-sm">
                  <Lock className="w-4 h-4 text-[#EAB308]" />
                  <span>
                    Bu xaritani ochish uchun oldingi xarita bossini yeng yoki{' '}
                    <b className="text-[#F5F2EB]">{activeRealm.unlockLevel}-darajaga</b> chiq.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Focused Boss Dossier Card beneath Map */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.09] overflow-hidden grid md:grid-cols-12 items-stretch">
            <div className="md:col-span-4 relative h-44 sm:h-52 md:h-auto md:min-h-[200px] bg-[#171A22] overflow-hidden">
              <img
                src={getBossArtworkUrl(focusedBoss.artKey)}
                alt={focusedBoss.name}
                className={`w-full h-full object-cover object-top ${focusedUnlocked ? '' : 'grayscale brightness-50'}`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-transparent to-transparent md:bg-gradient-to-r md:from-transparent md:to-[#111318]" />
              {focusedBoss.isRealmBoss && (
                <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#09090B]/90 border border-[#EAB308]/50 text-[#FDE047] text-[10px] font-bold uppercase tracking-wider">
                  <Crown className="w-3.5 h-3.5" />
                  {activeRealm.id}-Xarita Bossi
                </div>
              )}
            </div>

            <div className="md:col-span-8 p-4 sm:p-6 flex flex-col justify-between gap-3 sm:gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] sm:text-xs font-mono mb-1">
                  <span style={{ color: activeRealm.accent }} className="font-bold uppercase">
                    {activeRealm.name} · {focusedBoss.stage}/10
                  </span>
                  <span className="text-white/20">·</span>
                  <span style={{ color: focusedDiff.color }} className="font-semibold uppercase">
                    {focusedDiff.label}
                  </span>
                  {focusedDone && (
                    <>
                      <span className="text-white/20">·</span>
                      <span className="text-[#22C55E] font-semibold">{t('battles.defeatedBadge')}</span>
                      {focusedStars > 0 && (
                        <span className="inline-flex items-center gap-0.5 ml-1">
                          {[1, 2, 3].map((i) => (
                            <Star
                              key={i}
                              className={`w-3.5 h-3.5 ${
                                i <= focusedStars ? 'text-[#FDE047] fill-[#FDE047]' : 'text-white/20'
                              }`}
                            />
                          ))}
                        </span>
                      )}
                    </>
                  )}
                  {focusedWounded && (
                    <>
                      <span className="text-white/20">·</span>
                      <span className="text-[#FCA5A5] font-extrabold uppercase">
                        {t('yarador.badge')} · {focusedWounded.remainingHp}/{focusedWounded.originalHp} HP
                      </span>
                    </>
                  )}
                </div>

                <h2 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                  {focusedBoss.name}
                </h2>
                <div className="text-xs font-semibold text-[#C4C8D4] mt-1">{focusedBoss.title}</div>
                <p className="text-xs sm:text-sm text-[#9398A6] mt-2 max-w-2xl">
                  {focusedWounded ? `${t('yarador.slogan')} (${t('yarador.expiresIn')}: ${formatCountdown(focusedWounded.expiresInSec)})` : focusedBoss.lore}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-white/[0.07]">
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-2 sm:gap-x-5 font-mono text-xs sm:text-sm tabular-nums">
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">{t('battles.hp')}</div>
                    <div className="font-bold text-[#F5F2EB] whitespace-nowrap">
                      {focusedWounded ? `${focusedWounded.remainingHp} / ${focusedBoss.hp}` : `${focusedBoss.hp} rep`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">{t('battles.time')}</div>
                    <div className="font-bold text-[#F5F2EB] whitespace-nowrap">
                      {focusedWounded
                        ? `${computeRevengeTimeLimit(focusedBoss.timeLimit, focusedWounded.remainingHp, focusedWounded.originalHp)}s`
                        : `${focusedBoss.timeLimit}s`}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">{t('battles.reward')}</div>
                    <div className="font-bold text-[#FF8047] whitespace-nowrap">+{focusedBoss.xp}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">YADRO</div>
                    <div className="font-bold text-[#EAB308] inline-flex items-center gap-1 whitespace-nowrap">
                      <CurrencyIcon size={13} />+{focusedBoss.reward}
                    </div>
                  </div>
                </div>

                {focusedUnlocked ? (
                  <button
                    type="button"
                    onClick={() => setSelected(focusedBoss)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-[#09090B] font-display text-xl sm:text-2xl font-extrabold uppercase tracking-wide transition-transform active:scale-95 cursor-pointer hover:brightness-110"
                    style={{
                      backgroundColor: focusedWounded ? '#EF4444' : focusedDone ? '#22C55E' : activeRealm.accent,
                      color: focusedWounded ? '#F5F2EB' : '#09090B'
                    }}
                  >
                    <Swords className="w-5 h-5" />
                    {focusedWounded
                      ? t('yarador.revengeBtn')
                      : focusedDone
                      ? t('battles.rematch')
                      : t('battles.fight')}
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#181B22] border border-white/10 text-xs font-mono font-semibold text-[#9398A6]">
                    <Lock className="w-4 h-4" />
                    {t('battles.lockedBossHint')} {focusedBoss.unlockLevel}
                  </div>
                )}
              </div>
            </div>
          </div>
      </div>
    </div>
  );
}

interface ArenaProps {
  boss: Boss;
  profile: Profile;
  isAdmin: boolean;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
  onBack: () => void;
  onSelectNext: (next: Boss) => void;
}

function Arena({ boss, profile, isAdmin, refresh, onCurrencyGain, onBack, onSelectNext }: ArenaProps) {
  const { t } = useT();
  const toast = useToast();
  const playerLevel = getLevelInfo(profile.xp).level;
  const realm = getRealm(boss.realmId);
  const diff = getDifficulty(boss.difficulty);
  const alreadyCompleted = profile.completed.includes(boss.id);
  const isPractice = alreadyCompleted;

  const [phase, setPhase] = useState<Phase>('loading');
  const [sessionReps, setSessionReps] = useState(0);
  const [ghostHpPct, setGhostHpPct] = useState(100);
  const [hitFlash, setHitFlash] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [critCount, setCritCount] = useState(0);
  const [comboBonusYadro, setComboBonusYadro] = useState(0);
  const [pops, setPops] = useState<FloatPop[]>([]);
  const [rageTriggered, setRageTriggered] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [targetHp, setTargetHp] = useState<number>(boss.hp);
  const [isRevenge, setIsRevenge] = useState<boolean>(false);
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restLeftSec, setRestLeftSec] = useState<number>(0);
  const [timeLimit, setTimeLimit] = useState(boss.timeLimit);
  const [timeLeft, setTimeLeft] = useState(boss.timeLimit);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [perfectReps, setPerfectReps] = useState(0);
  const [realRepsCount, setRealRepsCount] = useState(0);
  const [raidAddedThisFight, setRaidAddedThisFight] = useState(0);
  const [earnedStars, setEarnedStars] = useState<1 | 2 | 3>(1);
  const [defeatXpEarned, setDefeatXpEarned] = useState(0);
  const [newWounded, setNewWounded] = useState<WoundedBossState | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const refreshingRef = useRef(false);
  const lastRepTimeRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const fightStartedAtRef = useRef<number>(0);
  const repTimestampsRef = useRef<number[]>([]);
  const perfectRepsRef = useRef<number>(0);
  const realRepsRef = useRef<number>(0);
  const damageDealtRef = useRef<number>(0);
  const adminUsedRef = useRef<boolean>(false);
  const [adminPushing, setAdminPushing] = useState(false);

  const shadowTimeline = useMemo(() => getShadowTimeline(profile.id, boss.id), [profile.id, boss.id]);

  // Free realm-clear drop chest state
  const [realmDropOpen, setRealmDropOpen] = useState(false);
  const [realmDropResult, setRealmDropResult] = useState<DropOpenResult | null>(null);
  const [realmDropError, setRealmDropError] = useState<string | null>(null);
  const [realmDropClaimed, setRealmDropClaimed] = useState<boolean>(
    !configured && boss.isRealmBoss ? isDemoRealmDropClaimed(boss.realmId) : false
  );
  const realmChest = useMemo(() => getRealmDropChest(boss.realmId), [boss.realmId]);

  useEffect(() => {
    if (!boss.isRealmBoss) return;
    if (!configured) {
      setRealmDropClaimed(isDemoRealmDropClaimed(boss.realmId));
    } else {
      setRealmDropClaimed(false);
    }
  }, [boss.realmId, boss.isRealmBoss]);

  async function handleClaimRealmDrop() {
    setRealmDropOpen(true);
    setRealmDropResult(null);
    setRealmDropError(null);
    try {
      const res = await claimFreeRealmDrop(boss.realmId);
      setRealmDropResult(res);
      setRealmDropClaimed(true);
      await refresh();
    } catch (e) {
      const msg = (e as Error).message || 'Sanduq ochib bo‘lmadi';
      setRealmDropError(msg);
      if (/already|allaqachon/i.test(msg)) setRealmDropClaimed(true);
    }
  }

  // Delayed trailing rally damage bar on Boss HP
  const hpLeft = Math.max(0, targetHp - sessionReps);
  const hpRemainingPct = targetHp > 0 ? Math.max(0, (hpLeft / targetHp) * 100) : 0;
  const isRaging = phase === 'fighting' && restLeftSec <= 0 && hpRemainingPct > 0 && hpRemainingPct <= 35;
  const shadowReps = phase === 'fighting' && restLeftSec <= 0 ? getShadowRepsAt(shadowTimeline, elapsedMs, targetHp, timeLimit) : 0;
  const shadowDiff = sessionReps - shadowReps;

  useEffect(() => {
    const id = window.setTimeout(() => setGhostHpPct(hpRemainingPct), 260);
    return () => window.clearTimeout(id);
  }, [hpRemainingPct]);

  useEffect(() => {
    if (isRaging && !rageTriggered) {
      setRageTriggered(true);
      playRage();
      playCoachCue('rage', { force: true });
      toast(`${boss.name} G‘AZAB BOSQICHIDA!`, 'error');
    }
  }, [isRaging, rageTriggered, boss.name, toast]);

  // Combo decay if player pauses > comboDecayMs
  useEffect(() => {
    if (phase !== 'fighting' || combo === 0) return;
    const iv = window.setInterval(() => {
      if (lastRepTimeRef.current > 0 && Date.now() - lastRepTimeRef.current > GAME_CONFIG.comboDecayMs) {
        comboRef.current = 0;
        setCombo(0);
      }
    }, 500);
    return () => window.clearInterval(iv);
  }, [phase, combo]);

  // Rest countdown timer before a revenge fight begins
  useEffect(() => {
    if (!restEndsAt || phase !== 'fighting') return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000));
      setRestLeftSec(left);
      if (left <= 0) {
        setRestEndsAt(null);
        fightStartedAtRef.current = Date.now();
        if (!isPractice) {
          setDeadline(Date.now() + timeLimit * 1000);
        }
      }
    };
    tick();
    const iv = window.setInterval(tick, 500);
    return () => window.clearInterval(iv);
  }, [restEndsAt, phase, isPractice, timeLimit]);

  // Smooth elapsed timer for Shadow Race
  useEffect(() => {
    if (phase !== 'fighting' || restLeftSec > 0) return;
    const iv = window.setInterval(() => {
      if (fightStartedAtRef.current > 0) {
        setElapsedMs(Date.now() - fightStartedAtRef.current);
      }
    }, 250);
    return () => window.clearInterval(iv);
  }, [phase, restLeftSec]);

  // Next boss in sequence (even across maps!)
  const nextBoss = useMemo(() => {
    const sameRealmNext = BOSSES.find((b) => b.realmId === boss.realmId && b.stage === boss.stage + 1);
    if (sameRealmNext) return sameRealmNext;
    if (boss.realmId < REALMS.length) {
      return BOSSES.find((b) => b.realmId === (boss.realmId + 1) && b.stage === 1) ?? null;
    }
    return null;
  }, [boss]);

  const unlockedNextRealm = boss.isRealmBoss && boss.realmId < REALMS.length && phase === 'won';

  function finalizeDefeat(dealt: number) {
    if (adminUsedRef.current) {
      setDefeatXpEarned(0);
      setNewWounded(null);
      setPhase('lost');
      return;
    }
    const { wounded: nextWounded, defeatXp } = recordBossDefeat(profile.id, boss, dealt, targetHp);
    setNewWounded(nextWounded);
    setDefeatXpEarned(defeatXp);
    recordActivitySession(profile.id, { reps: realRepsRef.current, combo: maxCombo });
    playCoachCue('defeat', { force: true });
    if (!configured && defeatXp > 0) {
      awardDemoDefeatXp(defeatXp);
      refresh();
    }
    setPhase('lost');
  }

  function finalizeVictory(remainingSec: number, limitSec: number) {
    if (adminUsedRef.current) {
      setEarnedStars(1);
      setPhase('won');
      return;
    }
    const starRes = computeBossStars(remainingSec, limitSec, perfectRepsRef.current, realRepsRef.current);
    setEarnedStars(starRes.stars);
    recordBossVictory(profile.id, boss.id, starRes.stars, repTimestampsRef.current);
    const { newRecord } = recordActivitySession(profile.id, {
      reps: realRepsRef.current,
      combo: Math.max(maxCombo, comboRef.current)
    });
    playCoachCue(newRecord ? 'record' : 'victory', { force: true });
    setPhase('won');
  }

  useEffect(() => {
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    setCritCount(0);
    setComboBonusYadro(0);
    setRageTriggered(false);
    setPops([]);
    setSessionReps(0);
    setGhostHpPct(100);
    setElapsedMs(0);
    setPerfectReps(0);
    setRealRepsCount(0);
    setRaidAddedThisFight(0);
    setDefeatXpEarned(0);
    setNewWounded(null);
    setShareOpen(false);
    lastRepTimeRef.current = 0;
    repTimestampsRef.current = [];
    perfectRepsRef.current = 0;
    realRepsRef.current = 0;
    damageDealtRef.current = 0;
    adminUsedRef.current = false;

    const existingWounded = !alreadyCompleted ? getWoundedBossDetails(profile.id) : null;
    const useRevenge = Boolean(existingWounded && existingWounded.bossId === boss.id);
    const goalHp = useRevenge && existingWounded ? existingWounded.remainingHp : boss.hp;
    const limitSec =
      useRevenge && existingWounded
        ? computeRevengeTimeLimit(boss.timeLimit, existingWounded.remainingHp, existingWounded.originalHp)
        : boss.timeLimit;
    const waitRest = useRevenge && existingWounded && existingWounded.restInSec > 0 ? existingWounded.restEndsAt : null;

    setIsRevenge(useRevenge);
    setTargetHp(goalHp);
    setTimeLimit(limitSec);
    setTimeLeft(limitSec);
    setRestEndsAt(waitRest);
    setRestLeftSec(waitRest ? Math.max(0, Math.ceil((waitRest - Date.now()) / 1000)) : 0);

    if (!configured) {
      resetDemoBossSession(boss.id);
      if (waitRest || isPractice) {
        setDeadline(null);
        fightStartedAtRef.current = waitRest ? 0 : Date.now();
      } else {
        setDeadline(Date.now() + limitSec * 1000);
        fightStartedAtRef.current = Date.now();
      }
      setPhase('fighting');
      if (!waitRest) playCoachCue('start', { force: true });
      return;
    }
    if (isPractice) {
      fightStartedAtRef.current = Date.now();
      setPhase('fighting');
      playCoachCue('start', { force: true });
      return;
    }
    let cancelled = false;
    setPhase('loading');
    async function init() {
      try {
        const { data: ex } = await supabase.rpc('get_boss_session', { p_boss_id: boss.id });
        if (cancelled) return;
        if (ex) {
          const e = ex as { session_id: string; deadline: string; time_limit: number; remaining: number };
          setSessionId(e.session_id);
          setDeadline(waitRest ? null : Date.parse(e.deadline));
          setTimeLimit(useRevenge ? limitSec : e.time_limit);
          setTimeLeft(useRevenge ? limitSec : e.remaining);
          fightStartedAtRef.current = waitRest ? 0 : Date.now();
          setPhase('fighting');
          return;
        }
        const { data, error } = await supabase.rpc('start_boss_session', { p_boss_id: boss.id });
        if (cancelled) return;
        if (error || !data) {
          toast('Jang boshlanmadi', 'error');
          return;
        }
        const d = data as { session_id: string; deadline: string; time_limit: number };
        setSessionId(d.session_id);
        setDeadline(waitRest ? null : useRevenge ? Date.now() + limitSec * 1000 : Date.parse(d.deadline));
        setTimeLimit(useRevenge ? limitSec : d.time_limit);
        setTimeLeft(useRevenge ? limitSec : d.time_limit);
        fightStartedAtRef.current = waitRest ? 0 : Date.now();
        setPhase('fighting');
      } catch {
        if (!cancelled) toast('Jang boshlanmadi', 'error');
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [boss, alreadyCompleted, isPractice, profile.id, toast]);

  // Countdown timer
  useEffect(() => {
    if (!deadline || phase !== 'fighting' || isPractice || restLeftSec > 0) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0) {
        finalizeDefeat(damageDealtRef.current);
        if (configured && sessionId) {
          supabase.rpc('end_boss_session', { p_session_id: sessionId, p_status: 'lost' }).then(() => refresh());
        }
      }
    };
    tick();
    const iv = window.setInterval(tick, 500);
    return () => window.clearInterval(iv);
  }, [deadline, phase, sessionId, isPractice, restLeftSec, refresh]);

  function pushPop(label: string, crit: boolean) {
    const id = Date.now() + Math.random();
    const left = 30 + Math.random() * 40;
    setPops((prev) => [...prev.slice(-4), { id, label, crit, left }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 860);
  }

  async function applyRepResult(res: RepResult, quality?: RepQuality) {
    if (res.time_expired) {
      finalizeDefeat(damageDealtRef.current);
      return;
    }

    const now = Date.now();
    const isPerfect = Boolean(quality?.isPerfect);
    const dmg = getRepDamage(isPerfect);

    const fast = lastRepTimeRef.current > 0 && now - lastRepTimeRef.current <= GAME_CONFIG.comboDecayMs;
    const nextCombo = fast ? comboRef.current + 1 : 1;
    lastRepTimeRef.current = now;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    setMaxCombo((prev) => Math.max(prev, nextCombo));

    // Track real rep & clean-form counts + shadow timestamps
    realRepsRef.current += 1;
    setRealRepsCount(realRepsRef.current);
    if (isPerfect) {
      perfectRepsRef.current += 1;
      setPerfectReps(perfectRepsRef.current);
    }
    if (fightStartedAtRef.current > 0) {
      repTimestampsRef.current.push(Math.max(100, now - fightStartedAtRef.current));
    }

    // Track Weekly Raid contribution (strictly real reps, capped at 250/day)
    const raidRes = recordRaidDamage(profile.id, dmg);
    if (raidRes.accepted > 0) {
      setRaidAddedThisFight((prev) => prev + raidRes.accepted);
      if (configured) {
        supabase
          .rpc('contribute_weekly_raid', {
            p_week_key: getWeekKey(),
            p_boss_id: boss.id,
            p_damage: raidRes.accepted
          })
          .then(() => {}, () => {});
      }
    }

    const isComboCrit = nextCombo > 0 && nextCombo % 4 === 0;
    if (isPerfect) {
      setCritCount((c) => c + 1);
      playCrit();
      playCoachCue('crit');
      pushPop(`TOZA! -${dmg}`, true);
    } else if (isComboCrit) {
      setCritCount((c) => c + 1);
      playCrit();
      playCoachCue(nextCombo >= 10 ? 'combo10' : nextCombo >= 5 ? 'combo5' : 'nice');
      pushPop(`CRIT! x${nextCombo}`, true);
    } else if (nextCombo === 5) {
      playCoachCue('combo5');
      pushPop(`OLOV x${nextCombo}`, false);
    } else if (nextCombo === 10) {
      playCoachCue('combo10');
      pushPop(`OLOV x${nextCombo}`, false);
    } else if (nextCombo >= 5) {
      pushPop(`OLOV x${nextCombo}`, false);
    } else {
      pushPop(`-${dmg}`, false);
    }

    const nextDmg = Math.min(targetHp, damageDealtRef.current + dmg);
    const remHp = Math.max(0, targetHp - nextDmg);
    if (remHp === 1) playCoachCue('last1');
    else if (remHp === 3) playCoachCue('last3');
    else if (remHp === 5) playCoachCue('last5');
    else if (targetHp >= 14 && damageDealtRef.current < targetHp / 2 && nextDmg >= targetHp / 2) {
      playCoachCue('halfway');
    }
    damageDealtRef.current = nextDmg;
    setSessionReps(nextDmg);
    setHitFlash((k) => k + 1);
    setShakeKey((k) => k + 1);

    const wonNow = res.boss_defeated || nextDmg >= targetHp;
    if (wonNow) {
      // Modest bonus YADRO for high combo in Demo mode (rebalanced economy)
      let bonus = 0;
      if (!configured && nextCombo >= 6) {
        bonus = Math.min(8, Math.floor(nextCombo / 3));
        mutateDemo((s) => {
          pushDemoLedger(s, bonus, 'combo_bonus', `boss_${boss.id}`);
        });
        setComboBonusYadro(bonus);
        onCurrencyGain(bonus);
      }
      const remSec = deadline ? Math.max(0, Math.floor((deadline - now) / 1000)) : timeLeft;
      finalizeVictory(remSec, timeLimit);
      toast(
        bonus > 0
          ? `G‘alaba! ${boss.name} yengildi (+${res.boss_xp || boss.xp} XP, +${bonus} kombo YADRO)`
          : `G‘alaba! ${boss.name} mag‘lub etildi (+${res.boss_xp || boss.xp} XP)`,
        'success'
      );
      playBossWin();
    }
    if (res.currency > 0) {
      onCurrencyGain(res.currency);
    }
    if (res.leveled_up) {
      toast(`Yangi daraja! ${res.old_level} → ${res.level}`, 'levelup');
      playLevelUp();
    }
    if (res.offline) {
      toast('Oflayn — rep navbatga qo‘shildi', 'success');
    }
  }

  async function handlePushup(quality?: RepQuality) {
    if (phase !== 'fighting' || restLeftSec > 0) return;
    try {
      const dmg = getRepDamage(Boolean(quality?.isPerfect));
      const res = await recordRep({
        bossId: boss.id,
        sessionId: isPractice ? null : sessionId,
        damage: dmg,
        targetHp
      });
      await applyRepResult(res, quality);
      if (!refreshingRef.current) {
        refreshingRef.current = true;
        try {
          await refresh();
        } finally {
          refreshingRef.current = false;
        }
      }
    } catch {
      // keep fighting flow smooth
    }
  }

  async function handleAdminPush(n: number) {
    if (!isAdmin || phase !== 'fighting') return;
    setAdminPushing(true);
    try {
      if (configured) {
        const { error } = await supabase.rpc('admin_test_boss_rep', {
          p_boss_id: boss.id,
          p_count: n
        });
        if (error) {
          toast(error.message.includes('forbidden') ? '403: Faqat admin uchun' : error.message, 'error');
          return;
        }
      }
      // Isolated test preview ONLY — never alters XP, pushups, leaderboard, Raid, Shadow, Stars, or Duels
      adminUsedRef.current = true;
      const nextReps = Math.min(targetHp, sessionReps + n);
      setSessionReps(nextReps);
      setHitFlash((k) => k + 1);
      setShakeKey((k) => k + 1);
      pushPop(`TEST -${n}`, true);
      if (nextReps >= targetHp) {
        setEarnedStars(1);
        setPhase('won');
        toast(`Test yakunlandi (statistika o‘zgarmadi)`, 'success');
      } else {
        toast(`Test +${n} (reyting va Raidga qo‘shilmadi)`, 'success');
      }
    } catch (e) {
      toast((e as Error).message || 'Test xatolik', 'error');
    } finally {
      setAdminPushing(false);
    }
  }

  function retry() {
    const freshWounded = !alreadyCompleted ? getWoundedBossDetails(profile.id) : null;
    const useRevenge = Boolean(freshWounded && freshWounded.bossId === boss.id);
    const goalHp = useRevenge && freshWounded ? freshWounded.remainingHp : boss.hp;
    const limitSec =
      useRevenge && freshWounded
        ? computeRevengeTimeLimit(boss.timeLimit, freshWounded.remainingHp, freshWounded.originalHp)
        : boss.timeLimit;
    const waitRest = useRevenge && freshWounded && freshWounded.restInSec > 0 ? freshWounded.restEndsAt : null;

    setSessionReps(0);
    setGhostHpPct(100);
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    setCritCount(0);
    setComboBonusYadro(0);
    setRageTriggered(false);
    setPops([]);
    setElapsedMs(0);
    setPerfectReps(0);
    setRealRepsCount(0);
    setRaidAddedThisFight(0);
    setDefeatXpEarned(0);
    setNewWounded(null);
    repTimestampsRef.current = [];
    perfectRepsRef.current = 0;
    realRepsRef.current = 0;
    damageDealtRef.current = 0;
    adminUsedRef.current = false;

    setIsRevenge(useRevenge);
    setTargetHp(goalHp);
    setTimeLimit(limitSec);
    setTimeLeft(limitSec);
    setRestEndsAt(waitRest);
    setRestLeftSec(waitRest ? Math.max(0, Math.ceil((waitRest - Date.now()) / 1000)) : 0);

    if (!configured || isPractice) {
      resetDemoBossSession(boss.id);
      setDeadline(waitRest || isPractice ? null : Date.now() + limitSec * 1000);
      fightStartedAtRef.current = waitRest ? 0 : Date.now();
      setPhase('fighting');
      return;
    }
    setPhase('loading');
    supabase.rpc('start_boss_session', { p_boss_id: boss.id }).then(({ data }) => {
      if (!data) {
        setPhase('fighting');
        return;
      }
      const d = data as { session_id: string; deadline: string; time_limit: number };
      setSessionId(d.session_id);
      setDeadline(waitRest ? null : useRevenge ? Date.now() + limitSec * 1000 : Date.parse(d.deadline));
      setTimeLimit(useRevenge ? limitSec : d.time_limit);
      setTimeLeft(useRevenge ? limitSec : d.time_limit);
      fightStartedAtRef.current = waitRest ? 0 : Date.now();
      setPhase('fighting');
    });
  }

  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  const timePct = timeLimit > 0 ? Math.min(100, (timeLeft / timeLimit) * 100) : 0;
  const warn = timeLeft <= 10 && phase === 'fighting' && !isPractice && restLeftSec <= 0;
  const mm = Math.floor(timeLeft / 60);
  const ss = String(timeLeft % 60).padStart(2, '0');
  const fireMode = combo >= 5;
  const perfectPct = realRepsCount > 0 ? Math.round((perfectReps / realRepsCount) * 100) : 0;

  const requestExit = () => {
    if (phase === 'fighting' && realRepsCount > 0 && restLeftSec <= 0) {
      setExitConfirmOpen(true);
      return;
    }
    onBack();
  };

  return (
    <div className="fixed inset-0 z-50 h-dvh w-full bg-[#09090B] text-[#F5F2EB] overflow-hidden flex flex-col lg:grid lg:grid-cols-12 pt-[var(--safe-top)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]">
      {/* BOSS STAGE: Top ~30% on mobile, Right ~38% full-height on desktop */}
      <div
        key={shakeKey > 0 ? `s-${shakeKey}` : 's-0'}
        className={`relative shrink-0 h-[30dvh] min-h-[196px] max-h-[260px] lg:h-full lg:max-h-none lg:col-span-5 lg:order-2 overflow-hidden flex flex-col justify-between bg-[#111318] border-b lg:border-b-0 lg:border-l ${
          shakeKey > 0 ? 'animate-arena-shake' : ''
        } ${isRaging ? 'animate-rage-pulse border-[#EF4444]/70' : 'border-white/[0.1]'}`}
      >
        <img
          src={getBossArtworkUrl(boss.artKey)}
          alt={boss.name}
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover object-top transition-transform duration-150 ${
            phase === 'won' ? 'grayscale opacity-35 scale-95' : isRaging ? 'scale-105 saturate-125' : ''
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#09090B]/80 via-[#09090B]/30 to-[#09090B]/95" />

        {/* Hit Flash Overlay */}
        {hitFlash > 0 && (
          <div key={hitFlash} className="pointer-events-none absolute inset-0 bg-white animate-damage-flash" />
        )}

        {/* Floating Damage Numbers */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {pops.map((p) => (
            <div
              key={p.id}
              style={{ left: `${p.left}%`, top: '42%' }}
              className={`absolute font-display font-extrabold uppercase tracking-wide animate-dmg-pop drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] ${
                p.crit ? 'text-3xl sm:text-4xl text-[#FDE047]' : 'text-2xl sm:text-3xl text-[#FF8047]'
              }`}
            >
              {p.label}
            </div>
          ))}
        </div>

        {/* Top Bar inside Boss Stage */}
        <div className="relative z-10 px-3 pt-2.5 sm:px-4 sm:pt-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={requestExit}
              aria-label="Orqaga"
              className="w-9 h-9 rounded-lg bg-[#09090B]/75 backdrop-blur-sm border border-white/15 flex items-center justify-center text-[#F5F2EB] hover:border-[#FF5C1A]/60 shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div
                className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase truncate"
                style={{ color: isRevenge ? '#FCA5A5' : realm.accent }}
              >
                <span className="truncate">
                  {isRevenge ? `${t('yarador.revengeMode')} · ` : ''}
                  {realm.name} · {boss.stage}/10
                </span>
                {boss.isRealmBoss && <Crown className="w-3 h-3 text-[#EAB308] shrink-0" />}
              </div>
              <h1 className="font-display text-xl sm:text-3xl lg:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
                {boss.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {phase === 'fighting' && combo >= 2 && (
              <div
                className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg font-mono text-xs font-extrabold uppercase tabular-nums animate-rep-pop ${
                  fireMode
                    ? 'bg-[#FF5C1A] text-[#09090B]'
                    : 'bg-[#1D1813]/90 border border-[#EAB308]/45 text-[#FDE047]'
                }`}
              >
                <Zap className="w-3 h-3" />
                {combo}x
              </div>
            )}

            {!isPractice && phase === 'fighting' && (
              <div
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#09090B]/80 backdrop-blur-sm border font-mono text-sm sm:text-lg font-bold tabular-nums leading-none ${
                  warn ? 'border-[#EF4444]/70 text-[#EF4444]' : 'border-white/15 text-[#F5F2EB]'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {mm}:{ss}
              </div>
            )}
          </div>
        </div>

        {/* Desktop-only Player Chip + Boss Lore */}
        <div className="hidden lg:flex relative z-10 flex-col gap-3 px-5 mt-auto mb-4">
          {isRaging && (
            <div className="w-fit inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#7F1D1D]/90 border border-[#EF4444]/70 text-[#FECACA] font-mono text-xs font-extrabold uppercase">
              <ShieldAlert className="w-4 h-4 text-[#FCA5A5]" />
              G‘azab bosqichi!
            </div>
          )}
          <div className="flex items-center gap-2.5">
            <AvatarCircle avatarId={profile.avatar_id} size="sm" selected />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#F5F2EB] truncate">{profile.full_name}</div>
              <div className="text-[10px] font-mono text-[#EAB308]">LVL {playerLevel} · <span style={{ color: diff.color }}>{diff.label}</span></div>
            </div>
          </div>
          <p className="text-xs text-[#C4C8D4] leading-relaxed">{boss.lore}</p>
        </div>

        {/* Bottom Compact Boss HP + Shadow Race + Admin-only Test Controls */}
        <div className="relative z-10 px-3 pb-2.5 sm:px-4 sm:pb-3.5 space-y-1.5">
          {/* Timer Rail */}
          {!isPractice && phase === 'fighting' && (
            <div className="h-1 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${warn ? 'bg-[#EF4444]' : ''}`}
                style={{ width: `${timePct}%`, backgroundColor: warn ? undefined : realm.accent }}
              />
            </div>
          )}

          {/* HP Readout + Bar */}
          <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
            <span className={`font-bold truncate ${isRaging || isRevenge ? 'text-[#FCA5A5]' : 'text-[#C4C8D4]'}`}>
              {isRaging ? 'G‘AZABDA · HP' : isRevenge ? `${t('yarador.revengeMode')} · HP` : 'BOSS HP'}
              {critCount > 0 && <span className="text-[#FDE047] ml-2">CRIT ×{critCount}</span>}
            </span>
            <span className="text-sm sm:text-base font-extrabold text-[#F5F2EB] shrink-0">
              {hpLeft} <span className="text-[#9398A6] font-normal">/ {targetHp}</span>
            </span>
          </div>

          <div className="relative h-3 rounded-full bg-black/75 border border-white/15 overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#FDE047]/65 transition-all duration-500 ease-out"
              style={{ width: `${ghostHpPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#DC2626] to-[#FF5C1A] transition-all duration-150"
              style={{ width: `${hpRemainingPct}%` }}
            />
          </div>

          {/* Ultra-Compact Shadow Race Bar + Admin Test Strip */}
          <div className="flex items-center justify-between gap-2">
            {phase === 'fighting' && restLeftSec <= 0 ? (
              <div className="flex items-center gap-2 flex-1 min-w-0 font-mono text-[10px] tabular-nums">
                <Ghost className="w-3 h-3 text-[#38BDF8] shrink-0" />
                <div className="relative flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 bg-[#38BDF8]/65 transition-all duration-200"
                    style={{ width: `${targetHp > 0 ? Math.min(100, (shadowReps / targetHp) * 100) : 0}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 bg-[#FF5C1A] transition-all duration-150"
                    style={{ width: `${targetHp > 0 ? Math.min(100, (sessionReps / targetHp) * 100) : 0}%` }}
                  />
                </div>
                <span className={`font-bold shrink-0 ${shadowDiff > 0 ? 'text-[#4ADE80]' : shadowDiff < 0 ? 'text-[#FCA5A5]' : 'text-[#FDE047]'}`}>
                  {shadowDiff > 0 ? `+${shadowDiff}` : shadowDiff}
                </span>
              </div>
            ) : (
              <span className="font-mono text-[10px] text-[#9398A6]">
                +{boss.xp} XP · {isPractice ? t('battles.practice') : `${targetHp} HP`}
              </span>
            )}

            {isAdmin && phase === 'fighting' && restLeftSec <= 0 && (
              <div className="flex items-center gap-1 shrink-0" title="Faqat admin testi — reyting va Raidga qo‘shilmaydi">
                {[1, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={adminPushing}
                    onClick={() => handleAdminPush(n)}
                    className="px-1.5 py-0.5 rounded bg-[#09090B]/85 border border-white/15 text-[10px] font-mono font-bold text-[#C4C8D4] hover:border-[#FF5C1A] cursor-pointer"
                  >
                    +{n}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CAMERA / OUTCOME AREA: Remaining ~70% on mobile, Left ~62% full-height on desktop */}
      <div className="relative flex-1 min-h-0 lg:col-span-7 lg:order-1 bg-[#09090B] overflow-hidden">
        {phase === 'loading' ? (
          <div className="h-full flex items-center justify-center p-4">
            <EmptyState icon={<Swords className="w-5 h-5" />} title={t('battles.preparing')} />
          </div>
        ) : phase === 'fighting' && restLeftSec > 0 ? (
          <div className="h-full p-6 text-center flex flex-col items-center justify-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-[#EF4444]/15 border border-[#EF4444]/40 flex items-center justify-center">
              <Clock className="w-8 h-8 text-[#FCA5A5]" />
            </div>
            <div className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#FCA5A5]">
              {t('yarador.restTimer')}
            </div>
            <div className="font-mono text-6xl font-extrabold text-[#F5F2EB] tabular-nums leading-none">
              {formatCountdown(restLeftSec)}
            </div>
            <p className="text-sm text-[#9398A6] max-w-xs">{t('yarador.slogan')}</p>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-white/15 text-sm font-semibold text-[#F5F2EB] hover:bg-white/[0.05] cursor-pointer"
            >
              {t('battles.viewMap')}
            </button>
          </div>
        ) : phase === 'fighting' ? (
          <Camera onPushup={handlePushup} variant="fullscreen" perfectCount={perfectReps} />
        ) : (
          <div className="h-full overflow-y-auto p-5 sm:p-8 flex flex-col items-center justify-center text-center">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-3 ${
                phase === 'won'
                  ? 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35'
                  : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35'
              }`}
            >
              {phase === 'won' ? <Trophy className="w-8 h-8" /> : <Flame className="w-8 h-8" />}
            </div>

            {phase === 'won' && (
              <div className="flex items-center justify-center gap-2 mb-2.5">
                {[1, 2, 3].map((i) => (
                  <Star
                    key={i}
                    className={`w-8 h-8 transition-transform ${
                      i <= earnedStars
                        ? 'text-[#FDE047] fill-[#FDE047] scale-105 drop-shadow-[0_0_10px_rgba(253,224,71,0.55)]'
                        : 'text-white/15'
                    }`}
                  />
                ))}
              </div>
            )}

            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
              {phase === 'won' ? t('battles.won') : t('battles.lost')}
            </h2>
            <p className="text-xs sm:text-sm text-[#9398A6] mt-2 max-w-sm">
              {unlockedNextRealm
                ? `Tabriklaymiz! ${getRealm((boss.realmId + 1) as RealmId).name} xaritasi ochildi!`
                : phase === 'won'
                ? `${boss.name} mag‘lub etildi. Keyingi bosqichga yo‘l ochiq!`
                : newWounded
                ? `${t('yarador.slogan')} ${t('yarador.remainingHp')}: ${newWounded.remainingHp}/${newWounded.originalHp} HP.`
                : t('yarador.defeatHint')}
            </p>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-md border-y border-white/[0.08] py-3.5 font-mono tabular-nums">
              <div>
                <div className="text-[10px] text-[#9398A6] uppercase">Rep</div>
                <div className="text-lg font-bold text-[#F5F2EB]">{realRepsCount || sessionReps}</div>
              </div>
              <div>
                <div className="text-[10px] text-[#9398A6] uppercase">{t('yarador.cleanRatio')}</div>
                <div className="text-lg font-bold text-[#4ADE80]">{perfectPct}%</div>
              </div>
              <div>
                <div className="text-[10px] text-[#9398A6] uppercase">{phase === 'won' ? 'XP' : t('yarador.defeatXpLabel')}</div>
                <div className="text-lg font-bold text-[#FF8047]">
                  {phase === 'won' ? `+${boss.xp}` : `+${defeatXpEarned}`}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#9398A6] uppercase">
                  {phase === 'won' ? 'YADRO' : t('yarador.raidAdded')}
                </div>
                <div className="text-lg font-bold text-[#EAB308]">
                  {phase === 'won' ? `+${boss.reward + comboBonusYadro}` : `+${raidAddedThisFight}`}
                </div>
              </div>
            </div>

            {phase === 'won' && raidAddedThisFight > 0 && (
              <div className="mt-2.5 text-xs font-mono text-[#38BDF8] tabular-nums">
                {t('yarador.raidAdded')}: +{raidAddedThisFight}
              </div>
            )}

            {phase === 'won' && (
              <div className="mt-3.5 w-full max-w-md">
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1A2033] hover:bg-[#242C45] border border-[#38BDF8]/40 text-[#E0F2FE] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#38BDF8]" />
                  {t('yarador.shareVictory')}
                </button>
              </div>
            )}

            {phase === 'won' && boss.isRealmBoss && (
              <div className="mt-2.5 w-full max-w-md">
                <button
                  type="button"
                  disabled={realmDropClaimed}
                  onClick={handleClaimRealmDrop}
                  className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-extrabold uppercase tracking-wider transition-all ${
                    realmDropClaimed
                      ? 'bg-white/[0.06] text-[#9398A6] border border-white/10 cursor-default'
                      : 'bg-[#FBBF24] hover:bg-[#F59E0B] text-[#09090B] shadow-lg shadow-[#FBBF24]/25 cursor-pointer'
                  }`}
                >
                  <Gift className="w-4 h-4" />
                  {realmDropClaimed
                    ? 'Xarita sandug‘i olingan ✓'
                    : 'Bepul xarita sandug‘ini ochish!'}
                </button>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2.5 w-full max-w-md">
              {phase === 'won' && nextBoss ? (
                <button
                  type="button"
                  onClick={() => onSelectNext(nextBoss)}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  {unlockedNextRealm ? 'Yangi Xarita' : 'Keyingi boss'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={retry}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] text-[#F5F2EB] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                  {newWounded ? t('yarador.revengeTitle') : 'Qayta urinish'}
                </button>
              )}
              <button
                type="button"
                onClick={onBack}
                className="flex-1 min-h-[44px] py-2.5 px-4 rounded-xl border border-white/12 text-[#F5F2EB] hover:bg-white/[0.04] text-sm font-semibold transition-colors cursor-pointer"
              >
                Xaritaga qaytish
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Exit Confirmation Modal */}
      {exitConfirmOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setExitConfirmOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#111318] border border-white/15 p-5 space-y-4 text-center"
          >
            <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB]">
              Jangdan chiqilsinmi?
            </h3>
            <p className="text-xs text-[#9398A6]">
              Hozir chiqsangiz, bu urinish to‘xtatiladi.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#FF5C1A] text-[#09090B] text-xs font-extrabold uppercase cursor-pointer"
              >
                Davom etish
              </button>
              <button
                type="button"
                onClick={onBack}
                className="flex-1 min-h-[42px] rounded-xl border border-white/15 text-[#F5F2EB] text-xs font-semibold cursor-pointer"
              >
                Chiqish
              </button>
            </div>
          </div>
        </div>
      )}

      {realmDropOpen && (
        <DropOpeningModal
          chest={realmChest}
          result={realmDropResult}
          error={realmDropError}
          canOpenAgain={false}
          onClose={() => {
            setRealmDropOpen(false);
            setRealmDropResult(null);
            setRealmDropError(null);
          }}
        />
      )}

      {shareOpen && (
        <VictoryShareModal
          boss={boss}
          playerName={profile.full_name}
          playerLevel={playerLevel}
          stars={earnedStars}
          reps={realRepsCount || sessionReps}
          perfectPct={perfectPct}
          timeLeftSec={timeLeft}
          maxCombo={maxCombo}
          isRevenge={isRevenge}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
