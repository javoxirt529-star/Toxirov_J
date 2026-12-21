import { useEffect, useRef, useState } from 'react';
import { Copy, Play, RotateCw, Swords, Trophy, Users } from 'lucide-react';
import type { Profile } from '../App';
import { supabase, configured } from '../lib/supabase';
import { mutateDemo, pushDemoLedger } from '../lib/demoStore';
import { Camera } from '../Camera';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { playBossWin, playRep } from '../lib/sound';
import { normalizeDuelState, type NormalizedDuelState } from '../lib/gameSync';
import { useT } from '../i18n';

type DuelState = NormalizedDuelState;

interface Props {
  profile: Profile;
  refresh: () => Promise<void>;
  onCurrencyGain: (n: number) => void;
}

const TARGET_OPTIONS = [10, 20, 30, 50];
const STAKE_OPTIONS = [0, 25, 50, 100];

export function Duels({ profile, refresh, onCurrencyGain }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [duel, setDuel] = useState<DuelState | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [targetReps, setTargetReps] = useState(20);
  const [stake, setStake] = useState(25);
  const [countdown, setCountdown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const botTimerRef = useRef<number | null>(null);
  const rewardedRef = useRef(false);

  useEffect(() => {
    return () => {
      if (botTimerRef.current) window.clearInterval(botTimerRef.current);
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

  // Bot simulation in Demo Mode
  useEffect(() => {
    if (configured || !duel || duel.status !== 'active') {
      if (botTimerRef.current) {
        window.clearInterval(botTimerRef.current);
        botTimerRef.current = null;
      }
      return;
    }

    botTimerRef.current = window.setInterval(() => {
      setDuel((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        if (Math.random() < 0.35) return prev;
        const nextGuest = Math.min(prev.target_reps, prev.guest_reps + 1);
        const finished = nextGuest >= prev.target_reps;
        return {
          ...prev,
          guest_reps: nextGuest,
          status: finished ? 'finished' : 'active',
          winner_id: finished ? 'demo-bot' : prev.winner_id
        };
      });
    }, 1850);

    return () => {
      if (botTimerRef.current) {
        window.clearInterval(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [duel?.id, duel?.status]);

  // Reward winner once in Demo Mode
  useEffect(() => {
    if (configured || !duel || duel.status !== 'finished' || rewardedRef.current) return;
    rewardedRef.current = true;
    const won = duel.winner_id === profile.id;
    if (won && duel.stake > 0) {
      const payout = duel.stake * 2;
      mutateDemo((s) => {
        pushDemoLedger(s, payout, 'duel_win', `duel_${duel.code}`);
      });
      onCurrencyGain(payout);
      playBossWin();
      toast(`Duelda g‘alaba! +${payout} YADRO`, 'levelup');
      refresh();
    } else if (won) {
      playBossWin();
      toast('Duelda g‘alaba qozondingiz!', 'success');
    } else {
      toast('Raqib birinchi bo‘lib marraga yetdi', 'error');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duel?.status, duel?.winner_id]);

  function runCountdown(onGo: () => void) {
    const steps = ['3', '2', '1', 'KETDIK!'];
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

  async function handleCreate() {
    setBusy(true);
    rewardedRef.current = false;
    try {
      if (!configured) {
        if (stake > 0) {
          mutateDemo((s) => {
            if (s.balance < stake) throw new Error('YADRO yetarli emas');
            pushDemoLedger(s, -stake, 'purchase', 'duel_stake');
          });
          await refresh();
        }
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
          guest_name: 'Temur (AI Raqib)',
          winner_id: null
        });
        toast(`Duel yaratildi · Kod: ${code}`, 'success');
        return;
      }

      const { data, error } = await supabase.rpc('create_duel', {
        p_target_reps: targetReps,
        p_stake: stake
      });
      if (error || !data) throw new Error(error?.message || 'Duel yaratilmadi');
      const norm = normalizeDuelState(data);
      if (!norm) throw new Error('Duel ma’lumoti noto‘g‘ri');
      setDuel(norm);
      if (stake > 0) await refresh();
      toast(`Duel yaratildi · Kod: ${norm.code}`, 'success');
    } catch (e) {
      toast((e as Error).message || 'Duel yaratilmadi', 'error');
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
        setDuel({
          id: `demo-${Date.now()}`,
          code: clean,
          status: 'waiting',
          target_reps: 20,
          stake: 0,
          host_id: 'demo-bot',
          guest_id: profile.id,
          host_reps: 0,
          guest_reps: 0,
          host_name: 'Bekzod Alimov',
          guest_name: profile.full_name,
          winner_id: null
        });
        toast('Duelga qo‘shildingiz', 'success');
        return;
      }
      const { data, error } = await supabase.rpc('join_duel', { p_code: clean });
      if (error || !data) throw new Error(error?.message || 'Kod topilmadi');
      const norm = normalizeDuelState(data);
      if (!norm) throw new Error('Duel ma’lumoti noto‘g‘ri');
      setDuel(norm);
      if (norm.stake > 0) await refresh();
      toast('Duelga qo‘shildingiz', 'success');
    } catch (e) {
      toast((e as Error).message || 'Duelga qo‘shilib bo‘lmadi', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStart() {
    if (!duel) return;
    if (!configured) {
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
      if (!configured) {
        if (duel.stake > 0) {
          mutateDemo((s) => {
            pushDemoLedger(s, duel.stake, 'duel_refund', `cancel_${duel.code}`);
          });
          await refresh();
        }
        setDuel(null);
        toast('Duel bekor qilindi', 'success');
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
        toast(duel.stake > 0 ? 'Duel bekor qilindi va garov qaytarildi' : 'Duel bekor qilindi', 'success');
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
    if (!configured) {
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
        error.message.includes('too_fast')
          ? 'Juda tez! Har bir push-upni aniq bajaring'
          : error.message || 'Rep qayd etilmadi',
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
        toast(`Duelda g‘alaba! +${payload.currency} YADRO`, 'levelup');
      } else {
        toast('Duelda g‘alaba qozondingiz!', 'success');
      }
      refresh();
    }
  }

  function copyCode() {
    if (!duel) return;
    navigator.clipboard?.writeText(duel.code).then(
      () => toast('Duel kodi nusxalandi', 'success'),
      () => toast(duel.code, 'success')
    );
  }

  // Lobby View
  if (!duel) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            {t('duels.title')}
          </h1>
          <p className="text-sm text-[#9398A6] mt-2">
            {t('duels.subtitle')}
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Create Duel */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-[#FF5C1A]/12 border border-[#FF5C1A]/30 flex items-center justify-center text-[#FF5C1A]">
                <Swords className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] leading-none">
                  Yangi duel
                </h2>
                <p className="text-xs text-[#9398A6] mt-0.5">Maqsad va stavkani belgilang</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono text-[#9398A6] uppercase">Push-up soni</div>
              <div className="grid grid-cols-4 gap-2">
                {TARGET_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setTargetReps(n)}
                    className={`py-2.5 rounded-lg border font-mono text-sm font-bold tabular-nums transition-colors ${
                      targetReps === n
                        ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                        : 'bg-[#171A22] border-white/[0.08] text-[#C4C8D4] hover:border-white/20'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-mono text-[#9398A6] uppercase">Stavka (YADRO)</div>
              <div className="grid grid-cols-4 gap-2">
                {STAKE_OPTIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setStake(n)}
                    className={`py-2.5 rounded-lg border font-mono text-sm font-bold tabular-nums inline-flex items-center justify-center gap-1 transition-colors ${
                      stake === n
                        ? 'bg-[#EAB308] border-[#EAB308] text-[#09090B]'
                        : 'bg-[#171A22] border-white/[0.08] text-[#C4C8D4] hover:border-white/20'
                    }`}
                  >
                    {n === 0 ? 'Bepul' : n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={handleCreate}
              className="w-full py-3.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:opacity-60 text-[#09090B] text-sm font-extrabold uppercase tracking-wider transition-colors"
            >
              {busy ? 'Yaratilmoqda...' : 'Duel yaratish'}
            </button>
          </div>

          {/* Join Duel */}
          <div className="rounded-2xl bg-[#111318] border border-white/[0.08] p-6 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#171A22] border border-white/[0.1] flex items-center justify-center text-[#C4C8D4]">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] leading-none">
                    Kod bilan kirish
                  </h2>
                  <p className="text-xs text-[#9398A6] mt-0.5">Raqibingiz yuborgan 6 belgili kodni kiriting</p>
                </div>
              </div>

              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="MASALAN: A9F2K1"
                maxLength={10}
                className="w-full px-4 py-3.5 rounded-lg bg-[#0D0E12] border border-white/[0.1] focus:border-[#FF5C1A] outline-none font-mono text-lg tracking-widest text-[#F5F2EB] placeholder:text-[#6E7382] uppercase"
              />
            </div>

            <button
              type="button"
              disabled={busy || !codeInput.trim()}
              onClick={handleJoin}
              className="w-full py-3.5 rounded-lg border border-white/15 hover:bg-white/[0.05] disabled:opacity-45 text-[#F5F2EB] text-sm font-bold uppercase tracking-wider transition-colors"
            >
              Duelga qo‘shilish
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active / Waiting / Finished Duel View
  const isHost = duel.host_id === profile.id;
  const myReps = isHost ? duel.host_reps : duel.guest_reps;
  const oppReps = isHost ? duel.guest_reps : duel.host_reps;
  const oppName = isHost ? duel.guest_name : duel.host_name;
  const myPct = Math.min(100, (myReps / duel.target_reps) * 100);
  const oppPct = Math.min(100, (oppReps / duel.target_reps) * 100);
  const won = duel.status === 'finished' && duel.winner_id === profile.id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            Duel #{duel.code}
          </h1>
          <div className="text-xs font-mono text-[#9398A6] mt-1 flex items-center gap-2">
            <span>Maqsad: {duel.target_reps} push-up</span>
            <span className="text-white/20">·</span>
            <span className="inline-flex items-center gap-1 text-[#EAB308]">
              <CurrencyIcon size={13} /> {duel.stake * 2} mukofot
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={copyCode}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] border border-white/[0.08] text-xs font-mono text-[#C4C8D4] hover:text-[#F5F2EB]"
          >
            <Copy className="w-3.5 h-3.5" /> {duel.code}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleLeaveOrCancel}
            className="px-3.5 py-2 rounded-lg border border-white/[0.08] text-xs font-semibold text-[#9398A6] hover:text-[#F5F2EB] disabled:opacity-50"
          >
            {duel.status === 'waiting' && duel.host_id === profile.id ? 'Bekor qilish' : 'Chiqish'}
          </button>
        </div>
      </div>

      {/* VS Progress Strip */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#111318] border border-[#FF5C1A]/40 p-5 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold uppercase text-[#F5F2EB]">
              Siz ({profile.username})
            </span>
            <span className="font-mono text-2xl font-bold text-[#FF8047] tabular-nums">
              {myReps} / {duel.target_reps}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/[0.07] overflow-hidden">
            <div className="h-full bg-[#FF5C1A] transition-all duration-150" style={{ width: `${myPct}%` }} />
          </div>
        </div>

        <div className="rounded-xl bg-[#111318] border border-white/[0.08] p-5 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-2xl font-bold uppercase text-[#C4C8D4]">
              {oppName ?? 'Raqib kutilmoqda...'}
            </span>
            <span className="font-mono text-2xl font-bold text-[#9398A6] tabular-nums">
              {oppReps} / {duel.target_reps}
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
            {duel.guest_id ? 'Raqib tayyor' : 'Raqib kutilmoqda'}
          </div>
          <p className="text-sm text-[#9398A6] max-w-sm mx-auto">
            {duel.guest_id
              ? 'Boshlash tugmasini bosing va 3 soniyali sanashdan keyin poyga boshlanadi.'
              : `Do‘stingizga ${duel.code} kodini yuboring.`}
          </p>
          {duel.guest_id && duel.host_id === profile.id && (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-extrabold uppercase tracking-wider transition-colors"
            >
              <Play className="w-4 h-4" fill="currentColor" />
              Poygani boshlash
            </button>
          )}
          {duel.guest_id && duel.host_id !== profile.id && (
            <div className="text-xs font-mono text-[#EAB308]">
              Xona egasi poygani boshlashini kuting...
            </div>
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
            {won ? 'G‘alaba!' : 'Mag‘lubiyat'}
          </h2>
          <p className="text-sm text-[#9398A6] font-mono tabular-nums">
            Hisob: {myReps} — {oppReps}
          </p>
          <button
            type="button"
            onClick={() => setDuel(null)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors"
          >
            <RotateCw className="w-4 h-4" />
            Yangi duel
          </button>
        </div>
      )}
    </div>
  );
}
