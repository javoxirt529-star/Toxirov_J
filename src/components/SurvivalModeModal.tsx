import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Flame, Share2, Swords, Trophy, Zap } from 'lucide-react';
import type { Profile } from '../App';
import { Camera } from '../Camera';
import { getBossArtworkUrl } from '../levels';
import {
  buildChallengeShareUrl,
  getSurvivalWave,
  getWeekendBonusBossStatus,
  loadViralActivity,
  recordActivitySession
} from '../lib/viralFeatures';
import { playBossWin, playCrit, playLevelUp } from '../lib/sound';
import { playCoachCue } from '../lib/coachAudio';
import { recordRep } from '../lib/offline';
import { mutateDemo, pushDemoLedger } from '../lib/demoStore';
import { configured } from '../lib/supabase';
import { useToast } from './Toast';
import { CurrencyIcon } from './CurrencyIcon';
import { useT } from '../i18n';

export type SpecialArenaMode = 'survival' | 'weekend' | 'challenge';

interface Props {
  mode: SpecialArenaMode;
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
  onClose: () => void;
  /** Used when mode === 'challenge' */
  challengeTargetReps?: number;
  challengeCreator?: string;
  challengeTimeSec?: number;
}

export function SpecialArenaModal({
  mode,
  profile,
  refresh,
  onCurrencyGain,
  onClose,
  challengeTargetReps = 20,
  challengeCreator = 'Do‘st',
  challengeTimeSec = 60
}: Props) {
  const { t } = useT();
  const toast = useToast();
  const weekend = getWeekendBonusBossStatus();

  const [wave, setWave] = useState(1);
  const currentWaveDef = getSurvivalWave(wave);

  const initialHp =
    mode === 'survival'
      ? currentWaveDef.hp
      : mode === 'weekend'
      ? weekend.hp
      : challengeTargetReps;
  const initialTime =
    mode === 'survival'
      ? 45
      : mode === 'weekend'
      ? weekend.timeLimitSec
      : challengeTimeSec;

  const [targetHp, setTargetHp] = useState(initialHp);
  const [hpDone, setHpDone] = useState(0);
  const [totalReps, setTotalReps] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(initialTime);
  const [finished, setFinished] = useState<'playing' | 'won' | 'ended'>('playing');
  const [earnedYadro, setEarnedYadro] = useState(0);
  const [shakeKey, setShakeKey] = useState(0);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const finishedRef = useRef(false);
  const lastRepMsRef = useRef(0);
  const waveRef = useRef(1);
  const totalRepsRef = useRef(0);
  const comboRef = useRef(0);
  const maxComboRef = useRef(0);
  const yadroRef = useRef(0);

  const prevBest = loadViralActivity(profile.id).bestSurvivalWave;

  useEffect(() => {
    playCoachCue('start', { force: true });
  }, []);

  useEffect(() => {
    if (finished !== 'playing') return;
    const iv = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishSession(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(iv);
  }, [finished]);

  async function creditBonusYadro(amount: number, reason: string) {
    if (amount <= 0) return;
    yadroRef.current += amount;
    setEarnedYadro(yadroRef.current);
    onCurrencyGain(amount);
    if (!configured) {
      mutateDemo((s) => {
        s.balance += amount;
        s.totalEarned += amount;
        pushDemoLedger(s, amount, reason);
      });
      await refresh();
    }
  }

  function finishSession(won: boolean) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinished(won ? 'won' : 'ended');

    const clearedWaves = mode === 'survival' ? Math.max(0, waveRef.current - (won ? 0 : 1)) : undefined;
    const { newRecord } = recordActivitySession(profile.id, {
      reps: totalRepsRef.current,
      combo: maxComboRef.current,
      survivalWave: clearedWaves,
      weekendWindowKey: mode === 'weekend' && won ? weekend.windowKey : undefined
    });
    setIsNewRecord(newRecord);

    if (won || (mode === 'survival' && (clearedWaves ?? 0) >= 1)) {
      playBossWin();
      playCoachCue(newRecord ? 'record' : 'victory', { force: true });
      if (mode === 'weekend' && won) {
        const reward = weekend.baseYadro * weekend.bonusMultiplier;
        creditBonusYadro(reward, 'weekend_boss_2x').catch(() => {});
      } else if (mode === 'challenge' && won) {
        creditBonusYadro(12, 'link_challenge_win').catch(() => {});
      }
    } else {
      playCoachCue('defeat', { force: true });
    }
  }

  function handlePushup(meta?: { isPerfect?: boolean }) {
    if (finishedRef.current) return;
    const now = Date.now();
    const isPerfect = Boolean(meta?.isPerfect);
    const dmg = isPerfect ? 2 : 1;

    totalRepsRef.current += 1;
    setTotalReps(totalRepsRef.current);

    if (now - lastRepMsRef.current < 4500) {
      comboRef.current += 1;
    } else {
      comboRef.current = 1;
    }
    lastRepMsRef.current = now;
    setCombo(comboRef.current);
    if (comboRef.current > maxComboRef.current) {
      maxComboRef.current = comboRef.current;
      setMaxCombo(maxComboRef.current);
    }

    setShakeKey((k) => k + 1);
    if (isPerfect) {
      playCrit();
      playCoachCue('crit');
    } else if (comboRef.current === 5) {
      playCoachCue('combo5');
    } else if (comboRef.current === 10) {
      playCoachCue('combo10');
    }

    // Credit real push-up XP cleanly without altering campaign Boss 1 completion
    if (!configured) {
      mutateDemo((s) => {
        s.profile.pushups += 1;
        s.profile.xp += 5;
        s.profile.last_active_date = new Date().toISOString().slice(0, 10);
      });
    } else {
      recordRep({ bossId: 1, sessionId: null, damage: 1, targetHp: 9999 }).catch(() => {});
    }

    setHpDone((prev) => {
      const next = prev + dmg;
      const remaining = targetHp - next;
      if (remaining === 3) playCoachCue('last3');
      else if (remaining === 1) playCoachCue('last1');

      if (next >= targetHp) {
        if (mode === 'survival') {
          const clearedDef = getSurvivalWave(waveRef.current);
          playLevelUp();
          creditBonusYadro(clearedDef.yadroReward, `survival_wave_${waveRef.current}`).catch(() => {});
          waveRef.current += 1;
          const nextDef = getSurvivalWave(waveRef.current);
          setWave(waveRef.current);
          setTargetHp(nextDef.hp);
          setTimeLeft((tLeft) => Math.min(180, tLeft + clearedDef.bonusTimeSec));
          toast(`${t('viral.waveCleared')} +${clearedDef.bonusTimeSec}s · +${clearedDef.yadroReward} YADRO`, 'success');
          return 0;
        }
        finishSession(true);
        return targetHp;
      }
      return next;
    });
  }

  const remainingHp = Math.max(0, targetHp - hpDone);
  const hpPct = targetHp > 0 ? Math.max(0, (remainingHp / targetHp) * 100) : 0;

  const titleText =
    mode === 'survival'
      ? `${t('viral.waveShort')} ${wave}: ${currentWaveDef.name}`
      : mode === 'weekend'
      ? `${weekend.bossName} (2×)`
      : `VS ${challengeCreator}`;

  const artUrl =
    mode === 'survival'
      ? getBossArtworkUrl(currentWaveDef.artKey)
      : mode === 'weekend'
      ? weekend.artUrl
      : getBossArtworkUrl('shadow');

  const mm = Math.floor(timeLeft / 60);
  const ss = String(timeLeft % 60).padStart(2, '0');

  async function shareChallenge() {
    const url = buildChallengeShareUrl({
      creator: profile.username || profile.full_name.split(' ')[0],
      reps: Math.max(5, totalRepsRef.current || challengeTargetReps),
      timeSec: 60,
      level: 1,
      createdAt: Date.now()
    });
    const text = `Pushup Legends: ${totalRepsRef.current} push-up! ${url}`;
    try {
      await navigator.clipboard.writeText(text);
      toast(t('viral.challengeCopied'), 'success');
    } catch {
      toast(url, 'success');
    }
  }

  return (
    <div className="fixed inset-0 z-[70] h-dvh w-full bg-[#09090B] text-[#F5F2EB] overflow-hidden flex flex-col lg:grid lg:grid-cols-12 pt-[var(--safe-top)] pb-[var(--safe-bottom)] pl-[var(--safe-left)] pr-[var(--safe-right)]">
      {/* Top 30% Target Panel on mobile / Right column on desktop */}
      <div
        key={shakeKey > 0 ? `sa-${shakeKey}` : 'sa-0'}
        className={`relative shrink-0 h-[30dvh] min-h-[192px] max-h-[260px] lg:h-full lg:max-h-none lg:col-span-5 lg:order-2 overflow-hidden flex flex-col justify-between bg-[#111318] border-b lg:border-b-0 lg:border-l border-white/[0.1] ${
          shakeKey > 0 ? 'animate-arena-shake' : ''
        }`}
      >
        <img
          src={artUrl}
          alt={titleText}
          className="absolute inset-0 w-full h-full object-cover object-top opacity-65"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090B] via-[#09090B]/45 to-[#09090B]/70" />

        <div className="relative z-10 flex items-center justify-between gap-2 p-3 sm:p-4">
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.back')}
            className="w-10 h-10 rounded-xl bg-black/60 border border-white/15 flex items-center justify-center text-[#F5F2EB] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            {combo >= 3 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FF5C1A] text-[#09090B] font-mono text-xs font-black">
                <Flame className="w-3.5 h-3.5" />
                {combo}x
              </span>
            )}
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono text-sm font-black tabular-nums ${
                timeLeft <= 10 ? 'bg-[#EF4444]/90 border-[#FCA5A5] text-white' : 'bg-black/65 border-white/15 text-[#F5F2EB]'
              }`}
            >
              <Clock className="w-4 h-4" />
              {mm}:{ss}
            </div>
          </div>
        </div>

        <div className="relative z-10 p-3 sm:p-5 space-y-2">
          <div className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#FDE047]">
            {mode === 'survival'
              ? `${t('viral.survivalTitle')} · ${t('viral.best')}: ${prevBest}`
              : mode === 'weekend'
              ? t('viral.weekendLiveBadge')
              : t('viral.linkChallengeTitle')}
          </div>
          <h2 className="font-display text-2xl sm:text-4xl font-black uppercase text-[#F5F2EB] leading-none truncate">
            {titleText}
          </h2>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-mono tabular-nums">
              <span className="text-[#9398A6]">HP</span>
              <span className="font-bold text-[#F5F2EB]">
                {remainingHp} / {targetHp}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/[0.12] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-200 bg-gradient-to-r from-[#FF5C1A] to-[#EAB308]"
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 70% Fullscreen Live AI Camera OR Outcome */}
      <div className="flex-1 min-h-0 lg:col-span-7 lg:order-1 relative bg-[#09090B]">
        {finished === 'playing' ? (
          <Camera onPushup={handlePushup} variant="fullscreen" />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-4 overflow-y-auto">
            <div className="w-16 h-16 rounded-2xl bg-[#EAB308]/15 border border-[#EAB308]/50 flex items-center justify-center">
              {finished === 'won' ? (
                <Trophy className="w-8 h-8 text-[#FDE047]" />
              ) : (
                <Swords className="w-8 h-8 text-[#FF8047]" />
              )}
            </div>
            <h3 className="font-display text-4xl font-black uppercase text-[#F5F2EB]">
              {finished === 'won' ? t('yarador.shareTitle') : t('viral.survivalOver')}
            </h3>
            {isNewRecord && (
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold text-[#FDE047] uppercase">
                <Zap className="w-4 h-4" />
                {t('viral.newRecord')}
              </div>
            )}
            <div className="grid grid-cols-3 gap-3 w-full max-w-xs font-mono">
              <div className="rounded-xl bg-[#111318] border border-white/10 p-3">
                <div className="text-[10px] text-[#9398A6]">REP</div>
                <div className="text-xl font-black text-[#F5F2EB]">{totalReps}</div>
              </div>
              <div className="rounded-xl bg-[#111318] border border-white/10 p-3">
                <div className="text-[10px] text-[#9398A6]">{mode === 'survival' ? t('viral.waveShort') : 'COMBO'}</div>
                <div className="text-xl font-black text-[#38BDF8]">{mode === 'survival' ? Math.max(0, wave - 1) : `${maxCombo}x`}</div>
              </div>
              <div className="rounded-xl bg-[#111318] border border-white/10 p-3">
                <div className="text-[10px] text-[#9398A6]">YADRO</div>
                <div className="text-xl font-black text-[#EAB308] inline-flex items-center justify-center gap-1">
                  <CurrencyIcon size={14} />+{earnedYadro}
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-xs pt-2">
              <button
                type="button"
                onClick={shareChallenge}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] text-[#09090B] font-bold text-xs uppercase cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                {t('viral.challengeFriendBtn')}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] rounded-xl bg-[#FF5C1A] text-[#09090B] font-display text-xl font-extrabold uppercase cursor-pointer"
              >
                {t('common.done')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
