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
  Map as MapIcon,
  LayoutGrid,
  Zap,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Gift
} from 'lucide-react';
import type { Profile } from '../App';
import {
  BOSSES,
  REALMS,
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
import { BossCard } from '../components/BossCard';
import { Camera } from '../Camera';
import { recordRep, type RepResult } from '../lib/offline';
import { mutateDemo, pushDemoLedger, resetDemoBossSession } from '../lib/demoStore';
import { useToast } from '../components/Toast';
import { supabase, configured } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';
import { playBossWin, playCrit, playLevelUp, playRage } from '../lib/sound';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { AvatarCircle } from '../components/AvatarCircle';
import { DropOpeningModal } from '../components/DropOpeningModal';
import { useT } from '../i18n';
import {
  claimFreeRealmDrop,
  getRealmDropChest,
  isDemoRealmDropClaimed,
  type DropOpenResult
} from '../lib/drops';

type Phase = 'loading' | 'fighting' | 'won' | 'lost';

interface FloatPop {
  id: number;
  label: string;
  crit: boolean;
  left: number;
}

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

export function Battles({ profile, refresh, onCurrencyGain }: Props) {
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
  const [viewMode, setViewMode] = useState<'map' | 'grid'>('map');
  const [selected, setSelected] = useState<Boss | null>(null);
  const [focusedBossId, setFocusedBossId] = useState<number | null>(null);
  const realmStripRef = useRef<HTMLDivElement | null>(null);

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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('battles.title')}
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 font-mono tabular-nums">
            {REALMS.length} {t('battles.maps')} · {totalDefeated} / {BOSSES.length} {t('battles.defeated')} · LVL {info.level}
          </p>
        </div>

        {/* Controls: Prev/Next Map Switch + Map/Grid Switch */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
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

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === 'map' ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              {t('battles.viewMap')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {t('battles.viewGrid')}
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

      {/* Main Content: Interactive Winding Map OR Clean 10-Boss Grid */}
      {viewMode === 'map' ? (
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
            <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-10 pointer-events-none">
              <div
                className="font-mono text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.16em] sm:tracking-[0.2em]"
                style={{ color: activeRealm.accent }}
              >
                {activeRealm.id}-Xarita ({activeRealm.rangeLabel}) · {realmDefeated}/10
              </div>
              <div className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none drop-shadow-lg">
                {activeRealm.name}
              </div>
            </div>

            {/* Floating Left / Right Map Navigation Buttons */}
            {activeRealmId > 1 && (
              <button
                type="button"
                onClick={goPrevRealm}
                aria-label="Oldingi xaritaga o‘tish"
                className="absolute left-3 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#09090B]/80 hover:bg-[#09090B] border border-white/20 hover:border-white/50 text-[#F5F2EB] flex items-center justify-center shadow-2xl backdrop-blur-sm transition-all hover:scale-105 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {activeRealmId < REALMS.length && (
              <button
                type="button"
                onClick={goNextRealm}
                aria-label="Keyingi xaritaga o‘tish"
                className="absolute right-3 top-1/2 -translate-y-1/2 z-40 w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#09090B]/80 hover:bg-[#09090B] border border-white/20 hover:border-white/50 text-[#F5F2EB] flex items-center justify-center shadow-2xl backdrop-blur-sm transition-all hover:scale-105 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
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
              const isNext = unlocked && !done && nextTargetBoss.id === boss.id;
              const sizeCls = boss.isRealmBoss
                ? 'w-14 h-14 sm:w-16 sm:h-16 md:w-[74px] md:h-[74px]'
                : 'w-11 h-11 sm:w-13 sm:h-13 md:w-14 md:h-14';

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
                  {/* Pulsing Beacon for Next Unbeaten Boss */}
                  {isNext && (
                    <span
                      className="absolute inset-0 rounded-full animate-node-beacon pointer-events-none"
                      style={{ border: `2px solid ${activeRealm.accent}` }}
                    />
                  )}

                  <div
                    className={`${sizeCls} relative rounded-full overflow-hidden border-[3px] bg-[#09090B] shadow-2xl`}
                    style={{
                      borderColor: isSelected
                        ? '#FDE047'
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
                      <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <Lock className="w-4 h-4 text-[#C4C8D4]" />
                      </div>
                    )}
                  </div>

                  {/* Stage Number / Check Badge */}
                  <span
                    className={`absolute -bottom-1.5 -right-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-bold border border-[#09090B] shadow ${
                      done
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

                  {/* Tiny hover/selected name tag on desktop */}
                  <span
                    className={`hidden sm:block pointer-events-none absolute left-1/2 -translate-x-1/2 -top-6 whitespace-nowrap px-2 py-0.5 rounded bg-[#09090B]/90 border border-white/10 font-mono text-[9px] font-bold uppercase tracking-wide text-[#F5F2EB] transition-opacity ${
                      isSelected || isNext ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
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
                    </>
                  )}
                </div>

                <h2 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                  {focusedBoss.name}
                </h2>
                <div className="text-xs font-semibold text-[#C4C8D4] mt-1">{focusedBoss.title}</div>
                <p className="text-xs sm:text-sm text-[#9398A6] mt-2 max-w-2xl">{focusedBoss.lore}</p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pt-3 sm:pt-4 border-t border-white/[0.07]">
                <div className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-2 sm:gap-x-5 font-mono text-xs sm:text-sm tabular-nums">
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">{t('battles.hp')}</div>
                    <div className="font-bold text-[#F5F2EB] whitespace-nowrap">{focusedBoss.hp} rep</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-[#6E7382] truncate">{t('battles.time')}</div>
                    <div className="font-bold text-[#F5F2EB] whitespace-nowrap">{focusedBoss.timeLimit}s</div>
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
                    style={{ backgroundColor: focusedDone ? '#22C55E' : activeRealm.accent }}
                  >
                    <Swords className="w-5 h-5" />
                    {focusedDone ? t('battles.rematch') : t('battles.fight')}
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
      ) : (
        /* Clean 10-Boss Grid for active realm — every portrait is 100% unique! */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {realmBosses.map((b) => (
            <BossCard
              key={b.id}
              boss={b}
              completed={profile.completed.includes(b.id)}
              level={info.level}
              completedIds={profile.completed}
              onClick={() => setSelected(b)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface ArenaProps {
  boss: Boss;
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
  onBack: () => void;
  onSelectNext: (next: Boss) => void;
}

function Arena({ boss, profile, refresh, onCurrencyGain, onBack, onSelectNext }: ArenaProps) {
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
  const [timeLimit, setTimeLimit] = useState(boss.timeLimit);
  const [timeLeft, setTimeLeft] = useState(boss.timeLimit);
  const refreshingRef = useRef(false);
  const lastRepTimeRef = useRef<number>(0);
  const comboRef = useRef<number>(0);
  const [adminPushing, setAdminPushing] = useState(false);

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
  const hpLeft = Math.max(0, boss.hp - sessionReps);
  const hpRemainingPct = Math.max(0, (hpLeft / boss.hp) * 100);
  const isRaging = phase === 'fighting' && hpRemainingPct > 0 && hpRemainingPct <= 35;

  useEffect(() => {
    const id = window.setTimeout(() => setGhostHpPct(hpRemainingPct), 260);
    return () => window.clearTimeout(id);
  }, [hpRemainingPct]);

  useEffect(() => {
    if (isRaging && !rageTriggered) {
      setRageTriggered(true);
      playRage();
      toast(`${boss.name} G‘AZAB BOSQICHIDA!`, 'error');
    }
  }, [isRaging, rageTriggered, boss.name, toast]);

  // Combo decay if player pauses > 4.2s
  useEffect(() => {
    if (phase !== 'fighting' || combo === 0) return;
    const iv = window.setInterval(() => {
      if (lastRepTimeRef.current > 0 && Date.now() - lastRepTimeRef.current > 4200) {
        comboRef.current = 0;
        setCombo(0);
      }
    }, 500);
    return () => window.clearInterval(iv);
  }, [phase, combo]);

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

  useEffect(() => {
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    setCritCount(0);
    setComboBonusYadro(0);
    setRageTriggered(false);
    setPops([]);
    lastRepTimeRef.current = 0;

    if (!configured) {
      resetDemoBossSession(boss.id);
      setDeadline(isPractice ? null : Date.now() + boss.timeLimit * 1000);
      setTimeLeft(boss.timeLimit);
      setTimeLimit(boss.timeLimit);
      setPhase('fighting');
      return;
    }
    if (isPractice) {
      setPhase('fighting');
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
          setDeadline(Date.parse(e.deadline));
          setTimeLimit(e.time_limit);
          setTimeLeft(e.remaining);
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
        setDeadline(Date.parse(d.deadline));
        setTimeLimit(d.time_limit);
        setTimeLeft(d.time_limit);
        setPhase('fighting');
      } catch {
        if (!cancelled) toast('Jang boshlanmadi', 'error');
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, [boss, isPractice, toast]);

  // Countdown timer
  useEffect(() => {
    if (!deadline || phase !== 'fighting' || isPractice) return;
    const tick = () => {
      const left = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left <= 0) {
        setPhase('lost');
        if (configured && sessionId) {
          supabase.rpc('end_boss_session', { p_session_id: sessionId, p_status: 'lost' }).then(() => refresh());
        }
      }
    };
    tick();
    const iv = window.setInterval(tick, 500);
    return () => window.clearInterval(iv);
  }, [deadline, phase, sessionId, isPractice, refresh]);

  function pushPop(label: string, crit: boolean) {
    const id = Date.now() + Math.random();
    const left = 30 + Math.random() * 40;
    setPops((prev) => [...prev.slice(-4), { id, label, crit, left }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 860);
  }

  async function applyRepResult(res: RepResult) {
    if (res.time_expired) {
      setPhase('lost');
      return;
    }

    const now = Date.now();
    const fast = lastRepTimeRef.current > 0 && now - lastRepTimeRef.current <= 4200;
    const nextCombo = fast ? comboRef.current + 1 : 1;
    lastRepTimeRef.current = now;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    setMaxCombo((prev) => Math.max(prev, nextCombo));

    const isCrit = nextCombo > 0 && nextCombo % 4 === 0;
    if (isCrit) {
      setCritCount((c) => c + 1);
      playCrit();
      pushPop(`CRIT! x${nextCombo}`, true);
    } else if (nextCombo >= 5) {
      pushPop(`OLOV x${nextCombo}`, false);
    } else {
      pushPop(`-1`, false);
    }

    setSessionReps(res.session_reps);
    setHitFlash((k) => k + 1);
    setShakeKey((k) => k + 1);

    if (res.boss_defeated) {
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
      setPhase('won');
      toast(
        bonus > 0
          ? `G‘alaba! ${boss.name} yengildi (+${res.boss_xp} XP, +${bonus} kombo YADRO)`
          : `G‘alaba! ${boss.name} mag‘lub etildi (+${res.boss_xp} XP)`,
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

  async function handlePushup() {
    if (phase !== 'fighting') return;
    try {
      const res = await recordRep({ bossId: boss.id, sessionId: isPractice ? null : sessionId });
      await applyRepResult(res);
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
    if (phase !== 'fighting') return;
    setAdminPushing(true);
    const sid = isPractice ? null : sessionId;
    let lastRes: RepResult | null = null;
    for (let i = 0; i < n; i++) {
      try {
        const res = await recordRep({ bossId: boss.id, sessionId: sid });
        lastRes = res;
        setSessionReps(res.session_reps);
        setHitFlash((k) => k + 1);
        setShakeKey((k) => k + 1);
        if (res.boss_defeated || res.time_expired) break;
      } catch {
        break;
      }
    }
    if (lastRes) await applyRepResult(lastRes);
    setAdminPushing(false);
    await refresh();
  }

  function retry() {
    setSessionReps(0);
    setGhostHpPct(100);
    setCombo(0);
    comboRef.current = 0;
    setMaxCombo(0);
    setCritCount(0);
    setComboBonusYadro(0);
    setRageTriggered(false);
    setPops([]);
    if (!configured || isPractice) {
      resetDemoBossSession(boss.id);
      setDeadline(isPractice ? null : Date.now() + boss.timeLimit * 1000);
      setTimeLeft(boss.timeLimit);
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
      setDeadline(Date.parse(d.deadline));
      setTimeLimit(d.time_limit);
      setTimeLeft(d.time_limit);
      setPhase('fighting');
    });
  }

  const timePct = timeLimit > 0 ? Math.min(100, (timeLeft / timeLimit) * 100) : 0;
  const warn = timeLeft <= 10 && phase === 'fighting' && !isPractice;
  const mm = Math.floor(timeLeft / 60);
  const ss = String(timeLeft % 60).padStart(2, '0');
  const fireMode = combo >= 5;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] text-xs sm:text-sm font-medium text-[#9398A6] hover:text-[#F5F2EB] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{t('battles.viewMap')}</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-mono font-bold uppercase truncate" style={{ color: realm.accent }}>
              <span className="truncate">{realm.name} · {boss.stage}/10</span>
              {boss.isRealmBoss && <Crown className="w-3.5 h-3.5 text-[#EAB308] shrink-0" />}
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
              {boss.name}
            </h1>
            <div className="text-[11px] sm:text-xs font-mono text-[#9398A6] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span style={{ color: diff.color }}>{diff.label}</span>
              <span className="text-white/20">·</span>
              <span>HP {boss.hp}</span>
              <span className="text-white/20">·</span>
              <span className="text-[#FF8047]">+{boss.xp} XP</span>
              {isPractice && (
                <>
                  <span className="text-white/20">·</span>
                  <span className="text-[#22C55E]">{t('battles.practice')}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Player Anime Avatar & Profile Chip during Arena Fight */}
          <div className="inline-flex items-center gap-2 px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl bg-[#111318] border border-[#EAB308]/35">
            <AvatarCircle avatarId={profile.avatar_id} size="sm" selected />
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-bold text-[#F5F2EB] max-w-[120px] truncate">{profile.full_name}</div>
              <div className="text-[10px] font-mono text-[#EAB308]">LVL {playerLevel}</div>
            </div>
          </div>

          {/* Live Combo Badge */}
          {phase === 'fighting' && combo >= 2 && (
            <div
              className={`inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg font-mono text-xs sm:text-sm font-extrabold uppercase tabular-nums animate-rep-pop ${
                fireMode
                  ? 'bg-[#FF5C1A] text-[#09090B] shadow-lg shadow-[#FF5C1A]/35'
                  : 'bg-[#1D1813] border border-[#EAB308]/45 text-[#FDE047]'
              }`}
            >
              <Zap className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {combo}x
            </div>
          )}

          {!isPractice && phase === 'fighting' && (
            <div className={`flex items-center gap-1.5 sm:gap-2.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#111318] border ${warn ? 'border-[#EF4444]/60' : 'border-white/[0.08]'}`}>
              <Clock className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${warn ? 'text-[#EF4444]' : 'text-[#9398A6]'}`} />
              <span className={`font-mono text-lg sm:text-2xl font-bold tabular-nums leading-none ${warn ? 'text-[#EF4444]' : 'text-[#F5F2EB]'}`}>
                {mm}:{ss}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Timer Rail */}
      {!isPractice && phase === 'fighting' && (
        <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className={`h-full transition-all duration-300 ${warn ? 'bg-[#EF4444]' : ''}`}
            style={{ width: `${timePct}%`, backgroundColor: warn ? undefined : realm.accent }}
          />
        </div>
      )}

      {/* Split Battle Arena */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Boss Portrait & HP Stage */}
        <div
          key={shakeKey > 0 ? `s-${shakeKey}` : 's-0'}
          className={`lg:col-span-6 relative rounded-xl overflow-hidden border bg-[#111318] min-h-[390px] flex flex-col justify-end ${
            shakeKey > 0 ? 'animate-arena-shake' : ''
          } ${isRaging ? 'animate-rage-pulse border-[#EF4444]/70' : 'border-white/[0.08]'}`}
        >
          <img
            src={getBossArtworkUrl(boss.artKey)}
            alt={boss.name}
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-top transition-transform duration-150 ${
              phase === 'won' ? 'grayscale opacity-35 scale-95' : isRaging ? 'scale-105 saturate-125' : ''
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/45 to-transparent" />

          {/* Rage Banner */}
          {isRaging && (
            <div className="absolute top-4 left-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7F1D1D]/90 border border-[#EF4444]/70 text-[#FECACA] font-mono text-xs font-extrabold uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-[#FCA5A5]" />
              G‘azab bosqichi!
            </div>
          )}

          {/* Hit Flash Overlay */}
          {hitFlash > 0 && (
            <div key={hitFlash} className="pointer-events-none absolute inset-0 bg-white animate-damage-flash" />
          )}

          {/* Floating Damage Numbers */}
          <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
            {pops.map((p) => (
              <div
                key={p.id}
                style={{ left: `${p.left}%`, top: '44%' }}
                className={`absolute font-display font-extrabold uppercase tracking-wide animate-dmg-pop drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
                  p.crit ? 'text-4xl text-[#FDE047]' : 'text-3xl text-[#FF8047]'
                }`}
              >
                {p.label}
              </div>
            ))}
          </div>

          {/* Boss HP HUD */}
          <div className="relative z-10 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#C4C8D4] max-w-md">{boss.lore}</p>
              {critCount > 0 && (
                <span className="shrink-0 font-mono text-[11px] font-bold text-[#FDE047]">
                  CRIT ×{critCount}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
              <span className={isRaging ? 'text-[#FCA5A5] font-bold' : 'text-[#9398A6]'}>
                {isRaging ? 'G‘AZABDA · BOSS HP' : 'BOSS HP'}
              </span>
              <span className="text-lg font-bold text-[#F5F2EB]">
                {hpLeft} <span className="text-[#6E7382] font-normal">/ {boss.hp}</span>
              </span>
            </div>

            <div className="relative h-3.5 rounded-full bg-black/70 border border-white/15 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#FDE047]/65 transition-all duration-500 ease-out"
                style={{ width: `${ghostHpPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#DC2626] to-[#FF5C1A] transition-all duration-150"
                style={{ width: `${hpRemainingPct}%` }}
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/[0.08] text-xs font-mono">
              <span className="text-[#9398A6]">
                Rep: <b className="text-[#F5F2EB] tabular-nums">{sessionReps}</b>
                {maxCombo >= 2 && (
                  <>
                    <span className="text-white/20 mx-2">·</span>
                    Maks kombo: <b className="text-[#FDE047]">{maxCombo}x</b>
                  </>
                )}
              </span>
              {profile.is_admin && phase === 'fighting' && (
                <div className="flex items-center gap-1.5">
                  {[1, 5, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={adminPushing}
                      onClick={() => handleAdminPush(n)}
                      className="px-2 py-1 rounded bg-[#09090B]/80 border border-white/15 text-[11px] font-semibold text-[#C4C8D4] hover:text-[#F5F2EB] hover:border-[#FF5C1A]/50 transition-colors"
                    >
                      +{n}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Camera / Rep Tracker or Outcome Card */}
        <div className="lg:col-span-6 bg-[#111318] border border-white/[0.08] rounded-xl flex flex-col justify-center overflow-hidden">
          {phase === 'loading' ? (
            <EmptyState icon={<Swords className="w-5 h-5" />} title={t('battles.preparing')} />
          ) : phase === 'fighting' ? (
            <Camera onPushup={handlePushup} />
          ) : (
            <div className="p-8 text-center flex flex-col items-center justify-center min-h-[380px]">
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-5 ${
                  phase === 'won'
                    ? 'bg-[#22C55E]/15 text-[#22C55E] border border-[#22C55E]/35'
                    : 'bg-[#EF4444]/15 text-[#EF4444] border border-[#EF4444]/35'
                }`}
              >
                {phase === 'won' ? <Trophy className="w-8 h-8" /> : <Flame className="w-8 h-8" />}
              </div>
              <h2 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                {phase === 'won' ? t('battles.won') : t('battles.lost')}
              </h2>
              <p className="text-sm text-[#9398A6] mt-2 max-w-sm">
                {unlockedNextRealm
                  ? `Tabriklaymiz! ${getRealm((boss.realmId + 1) as RealmId).name} xaritasi ochildi!`
                  : phase === 'won'
                  ? `${boss.name} mag‘lub etildi. Keyingi bosqichga yo‘l ochiq!`
                  : 'Yana bir bor urinib ko‘ring — tez temp bilan kombo yig‘ing.'}
              </p>

              <div className="mt-6 grid grid-cols-4 gap-3 w-full max-w-md border-y border-white/[0.08] py-4 font-mono tabular-nums">
                <div>
                  <div className="text-[10px] text-[#9398A6] uppercase">Rep</div>
                  <div className="text-lg font-bold text-[#F5F2EB]">{sessionReps}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9398A6] uppercase">Kombo</div>
                  <div className="text-lg font-bold text-[#FDE047]">{maxCombo}x</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9398A6] uppercase">XP</div>
                  <div className="text-lg font-bold text-[#FF8047]">{phase === 'won' ? `+${boss.xp}` : '+0'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[#9398A6] uppercase">YADRO</div>
                  <div className="text-lg font-bold text-[#EAB308]">
                    {phase === 'won' ? `+${boss.reward + comboBonusYadro}` : '+0'}
                  </div>
                </div>
              </div>

              {phase === 'won' && boss.isRealmBoss && (
                <div className="mt-5 w-full max-w-md">
                  <button
                    type="button"
                    disabled={realmDropClaimed}
                    onClick={handleClaimRealmDrop}
                    className={`w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-extrabold uppercase tracking-wider transition-all ${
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

              <div className="mt-4 flex flex-wrap items-center gap-3 w-full max-w-md">
                {phase === 'won' && nextBoss ? (
                  <button
                    type="button"
                    onClick={() => onSelectNext(nextBoss)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    {unlockedNextRealm ? 'Yangi Xarita' : 'Keyingi boss'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={retry}
                    className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-4 h-4" />
                    Qayta urinish
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBack}
                  className="flex-1 py-3 px-4 rounded-xl border border-white/12 text-[#F5F2EB] hover:bg-white/[0.04] text-sm font-semibold transition-colors cursor-pointer"
                >
                  Xaritaga qaytish
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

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
    </div>
  );
}
