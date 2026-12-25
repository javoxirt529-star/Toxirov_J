import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Globe,
  Loader2,
  Play,
  RotateCw,
  Swords,
  Trophy,
  Users,
  X
} from 'lucide-react';
import type { Profile } from '../App';
import { supabase, configured } from '../lib/supabase';
import { mutateDemo, pushDemoLedger } from '../lib/demoStore';
import { getLevelInfo } from '../levels';
import { getDuelTierForLevel, pickDemoGlobalOpponent } from '../lib/avatars';
import type { Wallet } from '../lib/wallet';
import { Camera } from '../Camera';
import { AvatarCircle } from '../components/AvatarCircle';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { playBossWin, playRep } from '../lib/sound';
import { normalizeDuelState, type NormalizedDuelState } from '../lib/gameSync';
import { useT } from '../i18n';

type DuelState = NormalizedDuelState;

interface Props {
  profile: Profile;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

export function Duels({ profile, wallet, refresh, onCurrencyGain }: Props) {
  const { t } = useT();
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const tier = useMemo(() => getDuelTierForLevel(info.level), [info.level]);
  const balance = wallet?.balance ?? 0;

  const [duel, setDuel] = useState<DuelState | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [targetReps, setTargetReps] = useState<number>(tier.defaultReps);
  const [stake, setStake] = useState<number>(balance >= tier.defaultStake ? tier.defaultStake : 0);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const botTimerRef = useRef<number | null>(null);
  const searchTimerRef = useRef<number | null>(null);
  const rewardedRef = useRef(false);

  // Keep selections valid when level tier or balance changes
  useEffect(() => {
    if (!tier.reps.includes(targetReps)) setTargetReps(tier.defaultReps);
    if (!tier.stakes.includes(stake) || stake > balance) {
      setStake(balance >= tier.defaultStake ? tier.defaultStake : 0);
    }
  }, [tier, balance, targetReps, stake]);

  useEffect(() => {
    return () => {
      if (botTimerRef.current) window.clearInterval(botTimerRef.current);
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, []);

  // Realtime subscription when Supabase is configured
  useEffect(() => {
    if (!configured || !duel?.id) return;
    const duelId = duel.id;
    const syncDuel = async () => {
      const { data } = await supabase.rpc('get_duel_state', { p_duel_id: duelId });
      const norm = normalizeDuelState(data);
      if (norm) setDuel(norm);
    };
    const channel = supabase
      .channel(`duel-${duelId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duels', filter: `id=eq.${duelId}` },
        syncDuel
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duel_players', filter: `duel_id=eq.${duelId}` },
        syncDuel
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [duel?.id]);

  // Opponent simulation in Demo Mode (or fallback global AI opponent)
  const isDemoOpponent = !configured || duel?.guest_id === 'demo-bot' || duel?.host_id === 'demo-bot';
  useEffect(() => {
    if (!duel || duel.status !== 'active' || !isDemoOpponent) {
      if (botTimerRef.current) {
        window.clearInterval(botTimerRef.current);
        botTimerRef.current = null;
      }
      return;
    }

    const paceMs = Math.max(1250, 2250 - info.level * 12);
    botTimerRef.current = window.setInterval(() => {
      setDuel((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        if (Math.random() < 0.32) return prev;
        const amHost = prev.host_id === profile.id;
        const oppCurrent = amHost ? prev.guest_reps : prev.host_reps;
        const nextOpp = Math.min(prev.target_reps, oppCurrent + 1);
        const finished = nextOpp >= prev.target_reps;
        return {
          ...prev,
          host_reps: amHost ? prev.host_reps : nextOpp,
          guest_reps: amHost ? nextOpp : prev.guest_reps,
          status: finished ? 'finished' : 'active',
          winner_id: finished ? 'demo-bot' : prev.winner_id
        };
      });
    }, paceMs);

    return () => {
      if (botTimerRef.current) {
        window.clearInterval(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [duel?.id, duel?.status, isDemoOpponent, info.level, profile.id]);

  // Reward winner once in Demo Mode
  useEffect(() => {
    if (!duel || duel.status !== 'finished' || rewardedRef.current || !isDemoOpponent) return;
    rewardedRef.current = true;
    const won = duel.winner_id === profile.id;
    if (won && duel.stake > 0 && !configured) {
      const payout = duel.stake * 2;
      mutateDemo((s) => {
        pushDemoLedger(s, payout, 'duel_win', `duel_${duel.code}`);
      });
      onCurrencyGain(payout);
      playBossWin();
      toast(`${t('duels.toastWin')} +${payout} YADRO`, 'levelup');
      refresh();
    } else if (won) {
      playBossWin();
      toast(t('duels.toastWin'), 'success');
    } else {
      toast(t('duels.toastLose'), 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duel?.status, duel?.winner_id]);

  function runCountdown(onGo: () => void) {
    const steps = ['3', '2', '1', t('duels.go')];
    let idx = 0;
    setCountdown(steps[0]);
    const iv = window.setInterval(() => {
      idx += 1;
      if (idx >= steps.length) {
        window.clearInterval(iv);
        setCountdown(null);
        onGo();
      } else {
        setCountdown(steps[idx]);
      }
    }, 650);
  }

  function cancelGlobalSearch() {
    if (searchTimerRef.current) {
      window.clearTimeout(searchTimerRef.current);
      searchTimerRef.current = null;
    }
    setSearching(false);
  }

  async function handleGlobalMatch() {
    if (busy || searching) return;
    if (stake > balance) {
      toast(t('duels.noBalance'), 'error');
      return;
    }
    rewardedRef.current = false;
    setSearching(true);

    try {
      if (configured) {
        const { data, error } = await supabase.rpc('find_global_duel', {
          p_target_reps: targetReps,
          p_stake: stake
        });
        if (!error && data) {
          const norm = normalizeDuelState(data);
          if (norm) {
            setSearching(false);
            setDuel({ ...norm, is_global: true });
            if (stake > 0) await refresh();
            toast(norm.guest_id ? t('duels.matchFound') : t('duels.waitingOpponent'), 'success');
            if (norm.guest_id) {
              runCountdown(() => {
                setDuel((prev) => (prev ? { ...prev, status: 'active' } : prev));
              });
            }
            return;
          }
        }
      }

      // Demo Mode OR graceful queue fallback when global RPC isn't migrated yet
      searchTimerRef.current = window.setTimeout(async () => {
        try {
          if (!configured && stake > 0) {
            mutateDemo((s) => {
              if (s.balance < stake) throw new Error(t('duels.noBalance'));
              pushDemoLedger(s, -stake, 'purchase', 'global_duel_stake');
            });
            await refresh();
          }
          const opp = pickDemoGlobalOpponent(info.level);
          const code = `G${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
          setSearching(false);
          setDuel({
            id: `global-${Date.now()}`,
            code,
            status: 'waiting',
            target_reps: targetReps,
            stake: !configured ? stake : 0,
            host_id: profile.id,
            guest_id: 'demo-bot',
            host_reps: 0,
            guest_reps: 0,
            host_name: profile.full_name,
            guest_name: opp.name,
            host_avatar_id: profile.avatar_id || 'cinder',
            guest_avatar_id: opp.avatarId,
            host_level: info.level,
            guest_level: opp.level,
            is_global: true,
            winner_id: null
          });
          toast(`${t('duels.matchFound')} ${opp.name} (LVL ${opp.level})`, 'success');
          runCountdown(() => {
            setDuel((prev) => (prev ? { ...prev, status: 'active' } : prev));
          });
        } catch (err) {
          setSearching(false);
          toast((err as Error).message || t('common.error'), 'error');
        }
      }, 1450);
    } catch (e) {
      setSearching(false);
      toast((e as Error).message || t('common.error'), 'error');
    }
  }

  async function handleCreate() {
    if (stake > balance) {
      toast(t('duels.noBalance'), 'error');
      return;
    }
    setBusy(true);
    rewardedRef.current = false;
    try {
      if (!configured) {
        if (stake > 0) {
          mutateDemo((s) => {
            if (s.balance < stake) throw new Error(t('duels.noBalance'));
            pushDemoLedger(s, -stake, 'purchase', 'duel_stake');
          });
          await refresh();
        }
        const opp = pickDemoGlobalOpponent(info.level);
        const code = Math.random().toString(36).slice(2, 8).toUpperCase();
        setDuel({
          id: `demo-${Date.now()}`,
          code,
          status: 'waiting',
          target_reps: targetReps,
          stake,
          host_id: profile.id,
          guest_id: 'demo-bot',
          host_reps: 0,
          guest_reps: 0,
          host_name: profile.full_name,
          guest_name: opp.name,
          host_avatar_id: profile.avatar_id || 'cinder',
          guest_avatar_id: opp.avatarId,
          host_level: info.level,
          guest_level: opp.level,
          is_global: false,
          winner_id: null
        });
        toast(`${t('duels.toastCreated')} ${code}`, 'success');
        return;
      }

      const { data, error } = await supabase.rpc('create_duel', {
        p_target_reps: targetReps,
        p_stake: stake
      });
      if (error || !data) throw new Error(error?.message || t('common.error'));
      const norm = normalizeDuelState(data);
      if (!norm) throw new Error(t('common.error'));
      setDuel({
        ...norm,
        host_avatar_id: norm.host_avatar_id || profile.avatar_id || 'cinder',
        host_level: norm.host_level ?? info.level
      });
      if (stake > 0) await refresh();
      toast(`${t('duels.toastCreated')} ${norm.code}`, 'success');
    } catch (e) {
      toast((e as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    const clean = codeInput.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    rewardedRef.current = false;
    try {
      if (!configured) {
        const opp = pickDemoGlobalOpponent(info.level);
        setDuel({
          id: `demo-${Date.now()}`,
          code: clean,
          status: 'waiting',
          target_reps: targetReps,
          stake: 0,
          host_id: 'demo-bot',
          guest_id: profile.id,
          host_reps: 0,
          guest_reps: 0,
          host_name: opp.name,
          guest_name: profile.full_name,
          host_avatar_id: opp.avatarId,
          guest_avatar_id: profile.avatar_id || 'cinder',
          host_level: opp.level,
          guest_level: info.level,
          is_global: false,
          winner_id: null
        });
        toast(t('duels.toastJoined'), 'success');
        return;
      }
      const { data, error } = await supabase.rpc('join_duel', { p_code: clean });
      if (error || !data) throw new Error(error?.message || t('common.error'));
      const norm = normalizeDuelState(data);
      if (!norm) throw new Error(t('common.error'));
      setDuel({
        ...norm,
        guest_avatar_id: norm.guest_avatar_id || profile.avatar_id || 'cinder',
        guest_level: norm.guest_level ?? info.level
      });
      if (norm.stake > 0) await refresh();
      toast(t('duels.toastJoined'), 'success');
    } catch (e) {
      toast((e as Error).message || t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStart() {
    if (!duel) return;
    if (!configured || isDemoOpponent) {
      runCountdown(() => {
        setDuel((prev) => (prev ? { ...prev, status: 'active' } : prev));
      });
      return;
    }
    const { data, error } = await supabase.rpc('start_duel', { p_duel_id: duel.id });
    if (error) {
      toast(error.message, 'error');
      return;
    }
    const norm = normalizeDuelState(data);
    runCountdown(() => {
      setDuel((prev) => norm ?? (prev ? { ...prev, status: 'active' } : prev));
    });
  }

  async function handleLeaveOrCancel() {
    if (!duel) return;
    if (duel.status === 'waiting' && duel.host_id === profile.id) {
      if (!configured || isDemoOpponent) {
        if (!configured && duel.stake > 0) {
          mutateDemo((s) => {
            pushDemoLedger(s, duel.stake, 'duel_refund', `cancel_${duel.code}`);
          });
          await refresh();
        }
        setDuel(null);
        toast(t('duels.toastCancelled'), 'success');
        return;
      }
      setBusy(true);
      try {
        const { error } = await supabase.rpc('cancel_duel', { p_duel_id: duel.id });
        if (error) {
          toast(error.message, 'error');
          return;
        }
        await refresh();
        toast(duel.stake > 0 ? t('duels.toastCancelledRefund') : t('duels.toastCancelled'), 'success');
        setDuel(null);
      } finally {
        setBusy(false);
      }
      return;
    }
    setDuel(null);
  }

  async function handlePushup() {
    if (!duel || duel.status !== 'active') return;
    playRep();
    if (!configured || isDemoOpponent) {
      setDuel((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const isHost = prev.host_id === profile.id;
        const nextMine = Math.min(prev.target_reps, (isHost ? prev.host_reps : prev.guest_reps) + 1);
        const finished = nextMine >= prev.target_reps;
        return {
          ...prev,
          host_reps: isHost ? nextMine : prev.host_reps,
          guest_reps: isHost ? prev.guest_reps : nextMine,
          status: finished ? 'finished' : 'active',
          winner_id: finished ? profile.id : prev.winner_id
        };
      });
      return;
    }
    const { data, error } = await supabase.rpc('duel_rep', { p_duel_id: duel.id });
    if (error) {
      toast(
        error.message.includes('too_fast') ? t('duels.toastTooFast') : error.message || t('common.error'),
        'error'
      );
      return;
    }
    const payload = data as {
      reps?: number;
      won?: boolean;
      currency?: number;
      expired?: boolean;
      duel?: unknown;
    } | null;
    const nextFromPayload = normalizeDuelState(payload?.duel ?? payload);
    if (nextFromPayload) {
      setDuel(nextFromPayload);
    } else if (payload && typeof payload.reps === 'number') {
      setDuel((prev) => {
        if (!prev) return prev;
        const isHost = prev.host_id === profile.id;
        return {
          ...prev,
          host_reps: isHost ? payload.reps! : prev.host_reps,
          guest_reps: isHost ? prev.guest_reps : payload.reps!,
          status: payload.won || payload.expired ? 'finished' : prev.status,
          winner_id: payload.won ? profile.id : prev.winner_id
        };
      });
    }
    if (payload?.won) {
      playBossWin();
      if (payload.currency && payload.currency > 0) {
        onCurrencyGain(payload.currency);
        toast(`${t('duels.toastWin')} +${payload.currency} YADRO`, 'levelup');
      } else {
        toast(t('duels.toastWin'), 'success');
      }
      refresh();
    }
  }

  function copyCode() {
    if (!duel) return;
    navigator.clipboard?.writeText(duel.code).then(
      () => toast(t('duels.toastCopied'), 'success'),
      () => toast(duel.code, 'success')
    );
  }

  const tierLabel =
    tier.id === 'rookie'
      ? t('duels.tierRookie')
      : tier.id === 'fighter'
      ? t('duels.tierFighter')
      : tier.id === 'veteran'
      ? t('duels.tierVeteran')
      : t('duels.tierLegend');

  // Lobby View
  if (!duel) {
    return (
      <div className="space-y-5 sm:space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
              {t('duels.title')}
            </h1>
            <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5">{t('duels.subtitle')}</p>
          </div>

          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-[#111318] border border-white/[0.08] self-start sm:self-auto">
            <AvatarCircle avatarId={profile.avatar_id} size="sm" />
            <div className="text-left min-w-0">
              <div className="text-xs font-bold text-[#F5F2EB] leading-tight truncate">{profile.full_name}</div>
              <div className="text-[10px] font-mono text-[#EAB308] whitespace-nowrap">
                LVL {info.level} · {tierLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Fair Tier Rep & Stake Settings Bar (applies to BOTH Global & 1v1!) */}
        <div className="rounded-2xl bg-[#111318] border border-white/[0.09] p-4 sm:p-6 space-y-4 sm:space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-mono uppercase tracking-wider text-[#FF8047] font-bold">
              {t('duels.tierLabel')}: {tierLabel} (LVL {tier.minLevel}–{tier.maxLevel})
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-mono text-[#EAB308] tabular-nums whitespace-nowrap">
              <CurrencyIcon size={13} /> {balance.toLocaleString()} YADRO
            </span>
          </div>

          <div className="grid md:grid-cols-2 gap-4 sm:gap-5">
            <div className="space-y-2">
              <div className="text-[11px] sm:text-xs font-mono text-[#9398A6] uppercase">{t('duels.repsLabel')}</div>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {tier.reps.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTargetReps(n)}
                    className={`min-h-[42px] sm:min-h-[46px] px-1 rounded-xl border font-mono text-sm sm:text-base font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      targetReps === n
                        ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                        : 'bg-[#171A22] border-white/[0.08] text-[#C4C8D4] hover:border-white/25'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] sm:text-xs font-mono text-[#9398A6] uppercase">{t('duels.stakeLabel')}</div>
              <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                {tier.stakes.map((n) => {
                  const locked = n > balance;
                  return (
                    <button
                      key={n}
                      type="button"
                      disabled={locked}
                      onClick={() => setStake(n)}
                      title={locked ? t('duels.noBalance') : undefined}
                      className={`min-h-[42px] sm:min-h-[46px] px-1 rounded-xl border font-mono text-xs sm:text-sm font-bold tabular-nums inline-flex items-center justify-center transition-colors whitespace-nowrap ${
                        stake === n
                          ? 'bg-[#EAB308] border-[#EAB308] text-[#09090B]'
                          : locked
                          ? 'bg-[#0D0E12] border-white/[0.04] text-[#4B505C] cursor-not-allowed'
                          : 'bg-[#171A22] border-white/[0.08] text-[#C4C8D4] hover:border-white/25 cursor-pointer'
                      }`}
                    >
                      {n === 0 ? t('common.free') : n}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Two Primary Modes: Prominent GLOBAL ONLINE + 1v1 FRIEND */}
        <div className="grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Global Online Matchmaking HERO Card */}
          <div className="lg:col-span-7 rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#1B1726] via-[#131826] to-[#0F1320] border border-[#FF5C1A]/45 p-4 sm:p-8 flex flex-col justify-between gap-4 sm:gap-6 shadow-xl">
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/40 flex items-center justify-center text-[#FF5C1A] shrink-0">
                  <Globe className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none">
                    {t('duels.globalTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#9CA3AF] mt-1">{t('duels.globalDesc')}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 font-mono text-[11px] sm:text-xs text-[#C4C8D4] tabular-nums">
                <span className="whitespace-nowrap">
                  {t('duels.target')}: <b className="text-[#F5F2EB]">{targetReps}</b>
                </span>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-1 text-[#EAB308] whitespace-nowrap">
                  <CurrencyIcon size={13} />
                  {stake === 0 ? t('common.free') : `${stake * 2} ${t('duels.rewardPot')}`}
                </span>
                <span className="text-white/20">·</span>
                <span className="text-[#38BDF8] whitespace-nowrap">
                  {t('duels.fairRange')} LVL {tier.minLevel}–{tier.maxLevel}
                </span>
              </div>
            </div>

            {searching ? (
              <div className="rounded-2xl bg-black/40 border border-[#FF5C1A]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-3">
                  <Loader2 className="w-6 h-6 text-[#FF5C1A] animate-spin shrink-0" />
                  <div>
                    <div className="font-bold text-sm text-[#F5F2EB]">{t('duels.searching')}</div>
                    <div className="text-xs text-[#9398A6]">{t('duels.searchingSub')}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={cancelGlobalSearch}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-[#E5E7EB] hover:bg-white/[0.06] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  {t('duels.cancelSearch')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleGlobalMatch}
                className="w-full min-h-[50px] sm:min-h-[56px] rounded-2xl bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] font-display text-xl sm:text-3xl font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-transform active:scale-[0.99] cursor-pointer shadow-lg shadow-[#FF5C1A]/25"
              >
                <Globe className="w-5 h-5 sm:w-6 sm:h-6" />
                {t('duels.globalBtn')}
              </button>
            )}
          </div>

          {/* 1v1 Code Duel Card (kept alongside Global!) */}
          <div className="lg:col-span-5 rounded-3xl bg-[#111318] border border-white/[0.08] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#171A22] border border-white/[0.1] flex items-center justify-center text-[#C4C8D4]">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F2EB] leading-none">
                    {t('duels.privateTitle')}
                  </h2>
                  <p className="text-xs text-[#9398A6] mt-0.5">{t('duels.privateDesc')}</p>
                </div>
              </div>

              <button
                type="button"
                disabled={busy || searching}
                onClick={handleCreate}
                className="w-full min-h-[46px] rounded-xl bg-[#1A1D28] hover:bg-[#232736] border border-white/15 disabled:opacity-60 text-[#F5F2EB] text-sm font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Swords className="w-4 h-4 text-[#FF5C1A]" />
                {busy ? t('duels.creating') : t('duels.createBtn')}
              </button>

              <div className="flex items-center gap-2 text-[11px] font-mono text-[#6E7382] uppercase">
                <div className="flex-1 h-px bg-white/[0.07]" />
                <span>{t('duels.joinTitle')}</span>
                <div className="flex-1 h-px bg-white/[0.07]" />
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder={t('duels.joinPlaceholder')}
                  maxLength={10}
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none font-mono text-sm tracking-widest text-[#F5F2EB] placeholder:text-[#6E7382] uppercase"
                />
                <button
                  type="button"
                  disabled={busy || !codeInput.trim()}
                  onClick={handleJoin}
                  className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/[0.06] disabled:opacity-40 text-[#F5F2EB] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0"
                >
                  {t('duels.joinBtn')}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active / Waiting / Finished Duel View with BOTH players' avatars at top!
  const isHost = duel.host_id === profile.id;
  const myReps = isHost ? duel.host_reps : duel.guest_reps;
  const oppReps = isHost ? duel.guest_reps : duel.host_reps;
  const oppName = isHost ? duel.guest_name : duel.host_name;
  const myAvatarId = profile.avatar_id || (isHost ? duel.host_avatar_id : duel.guest_avatar_id) || 'cinder';
  const oppAvatarId = (isHost ? duel.guest_avatar_id : duel.host_avatar_id) || 'spark';
  const oppLevel = (isHost ? duel.guest_level : duel.host_level) ?? info.level;
  const myPct = Math.min(100, (myReps / duel.target_reps) * 100);
  const oppPct = Math.min(100, (oppReps / duel.target_reps) * 100);
  const won = duel.status === 'finished' && duel.winner_id === profile.id;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
            {duel.is_global ? `${t('duels.globalTitle')}` : `Duel #${duel.code}`}
          </h1>
          <div className="text-[11px] sm:text-xs font-mono text-[#9398A6] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="whitespace-nowrap">
              {t('duels.target')}: {duel.target_reps} push-up
            </span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1 text-[#EAB308] whitespace-nowrap">
              <CurrencyIcon size={13} /> {duel.stake * 2} {t('duels.rewardPot')}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!duel.is_global && (
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] text-xs font-mono text-[#C4C8D4] hover:text-[#F5F2EB] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> {duel.code}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleLeaveOrCancel}
            className="px-3.5 py-2 rounded-lg border border-white/[0.08] text-xs font-semibold text-[#9398A6] hover:text-[#F5F2EB] disabled:opacity-50 cursor-pointer"
          >
            {duel.status === 'waiting' && duel.host_id === profile.id ? t('common.cancel') : t('duels.leave')}
          </button>
        </div>
      </div>

      {/* Prominent Top VS HUD with Player & Opponent Anime Avatars */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#111318] border border-[#FF5C1A]/45 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AvatarCircle avatarId={myAvatarId} size="md" selected />
              <div className="min-w-0">
                <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] truncate leading-none">
                  {profile.full_name}
                </div>
                <div className="text-[11px] font-mono text-[#EAB308] mt-0.5">
                  {t('common.you')} · LVL {info.level}
                </div>
              </div>
            </div>
            <span className="font-mono text-2xl sm:text-3xl font-bold text-[#FF8047] tabular-nums shrink-0">
              {myReps}/{duel.target_reps}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full bg-[#FF5C1A] transition-all duration-150" style={{ width: `${myPct}%` }} />
          </div>
        </div>

        <div className="rounded-2xl bg-[#111318] border border-[#38BDF8]/35 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <AvatarCircle avatarId={oppAvatarId} size="md" locked={!oppName} />
              <div className="min-w-0">
                <div className="font-display text-2xl font-bold uppercase text-[#C4C8D4] truncate leading-none">
                  {oppName ?? t('duels.waitingOpponent')}
                </div>
                <div className="text-[11px] font-mono text-[#38BDF8] mt-0.5">
                  {oppName ? `LVL ${oppLevel}` : '...'}
                </div>
              </div>
            </div>
            <span className="font-mono text-2xl sm:text-3xl font-bold text-[#9398A6] tabular-nums shrink-0">
              {oppReps}/{duel.target_reps}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full bg-[#60A5FA] transition-all duration-150" style={{ width: `${oppPct}%` }} />
          </div>
        </div>
      </div>

      {/* Center Stage */}
      {countdown ? (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] py-20 text-center">
          <div className="font-display text-8xl font-extrabold uppercase text-[#FF5C1A] leading-none">
            {countdown}
          </div>
        </div>
      ) : duel.status === 'waiting' ? (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] py-14 px-6 text-center space-y-5">
          <div className="font-display text-3xl font-bold uppercase text-[#F5F2EB]">
            {duel.guest_id ? t('duels.opponentReady') : t('duels.waitingOpponent')}
          </div>
          <p className="text-sm text-[#9398A6] max-w-sm mx-auto">
            {duel.guest_id ? t('duels.startHint') : `${t('duels.shareCodeHint')} ${duel.code}`}
          </p>
          {duel.guest_id && duel.host_id === profile.id && (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" fill="currentColor" />
              {t('duels.startRace')}
            </button>
          )}
          {duel.guest_id && duel.host_id !== profile.id && (
            <div className="text-xs font-mono text-[#EAB308]">{t('duels.waitHost')}</div>
          )}
        </div>
      ) : duel.status === 'active' ? (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] overflow-hidden">
          <Camera onPushup={handlePushup} />
        </div>
      ) : (
        <div className="rounded-2xl bg-[#111318] border border-white/[0.08] py-14 px-6 text-center space-y-5">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border ${
              won
                ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#22C55E]'
                : 'bg-[#EF4444]/15 border-[#EF4444]/35 text-[#EF4444]'
            }`}
          >
            <Trophy className="w-8 h-8" />
          </div>
          <h2 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {won ? t('duels.winTitle') : t('duels.loseTitle')}
          </h2>
          <p className="text-sm text-[#9398A6] font-mono tabular-nums">
            {t('duels.score')}: {myReps} — {oppReps}
          </p>
          <button
            type="button"
            onClick={() => setDuel(null)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            {t('duels.newDuel')}
          </button>
        </div>
      )}
    </div>
  );
}
