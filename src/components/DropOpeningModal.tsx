import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Award, Coins, Crown, Flame, Gem, Shield, Sparkles, Star, X, Zap } from 'lucide-react';
import {
  DROP_RARITIES,
  REWARD_TYPE_LABELS,
  type DropConfig,
  type DropOpenResult,
  type DropRewardType
} from '../lib/drops';
import { getDropChestImage } from '../lib/dropArt';

type Stage = 'charge' | 'rumble' | 'burst' | 'reveal';

interface Props {
  chest: DropConfig;
  result: DropOpenResult | null;
  error: string | null;
  onClose: () => void;
  onOpenAgain?: () => void;
  canOpenAgain?: boolean;
}

function RewardTypeIcon({ type, color }: { type: DropRewardType; color: string }) {
  const cls = 'w-12 h-12';
  const style = { color };
  switch (type) {
    case 'yadro':
      return <Flame className={cls} style={style} />;
    case 'coins':
      return <Coins className={cls} style={style} />;
    case 'xp':
      return <Zap className={cls} style={style} />;
    case 'skin':
      return <Sparkles className={cls} style={style} />;
    case 'core':
      return <Gem className={cls} style={style} />;
    case 'effect':
      return <Star className={cls} style={style} />;
    case 'collectible':
      return <Crown className={cls} style={style} />;
    default:
      return <Award className={cls} style={style} />;
  }
}

export function DropOpeningModal({
  chest,
  result,
  error,
  onClose,
  onOpenAgain,
  canOpenAgain
}: Props) {
  const [stage, setStage] = useState<Stage>('charge');
  const [skipped, setSkipped] = useState(false);

  const meta = DROP_RARITIES[result?.rarity ?? 'D'];
  const isEpicOrHigher = meta.intensity >= 4;
  const isLegendaryOrHigher = meta.intensity >= 5;
  const isMythic = meta.code === 'SS';

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      if (result || error) setStage('reveal');
      return;
    }

    setStage('charge');
    setSkipped(false);
    const t1 = window.setTimeout(() => setStage('rumble'), 550);
    return () => window.clearTimeout(t1);
  }, [chest.id, result?.history_id]);

  useEffect(() => {
    if (!result && !error) return;
    if (skipped) {
      setStage('reveal');
      return;
    }
    if (error) {
      setStage('reveal');
      return;
    }

    // Longer dramatic buildup for S / SS tiers
    const rumbleDelay = isMythic ? 1450 : isLegendaryOrHigher ? 1200 : isEpicOrHigher ? 900 : 650;
    const tBurst = window.setTimeout(() => setStage('burst'), rumbleDelay);
    const tReveal = window.setTimeout(() => setStage('reveal'), rumbleDelay + 560);
    return () => {
      window.clearTimeout(tBurst);
      window.clearTimeout(tReveal);
    };
  }, [result, error, skipped, isMythic, isLegendaryOrHigher, isEpicOrHigher]);

  // Deterministic radial burst particles
  const particles = useMemo(() => {
    const count = isMythic ? 28 : isLegendaryOrHigher ? 22 : isEpicOrHigher ? 16 : 10;
    return Array.from({ length: count }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / count;
      const dist = 120 + (i % 4) * 48;
      return {
        id: i,
        tx: `${Math.round(Math.cos(angle) * dist)}px`,
        ty: `${Math.round(Math.sin(angle) * dist)}px`,
        size: i % 3 === 0 ? 10 : 6
      };
    });
  }, [isMythic, isLegendaryOrHigher, isEpicOrHigher]);

  function handleSkip() {
    setSkipped(true);
    if (result || error) setStage('reveal');
  }

  const activeColor = stage === 'charge' ? '#9398A6' : meta.color;
  const activeGlow = stage === 'charge' ? 'rgba(255,92,26,0.35)' : meta.glow;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-hidden select-none"
      style={{
        background:
          stage === 'reveal' && result
            ? `radial-gradient(circle at 50% 42%, ${meta.bgTint} 0%, rgba(9,9,11,0.97) 68%)`
            : 'rgba(6,6,8,0.96)'
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Sanduq ochilish animatsiyasi"
    >
      {/* Top Bar: Skip or Close */}
      <div className="absolute top-5 inset-x-5 flex items-center justify-between z-20">
        <div className="font-mono text-xs uppercase tracking-widest text-[#9398A6]">
          {chest.name}
        </div>
        {stage !== 'reveal' ? (
          <button
            type="button"
            onClick={handleSkip}
            className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-[#F5F2EB] text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
          >
            O‘tkazib yuborish
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-[#F5F2EB] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Anime Rotating Light Rays (A / S / SS) */}
      {(stage === 'burst' || stage === 'reveal') && result && isEpicOrHigher && (
        <div
          className="absolute w-[680px] h-[680px] rounded-full pointer-events-none opacity-35 animate-drop-rays-spin"
          style={{
            background: isMythic
              ? `repeating-conic-gradient(from 0deg, ${meta.color} 0deg 8deg, transparent 8deg 26deg, #FBBF24 26deg 31deg, transparent 31deg 45deg)`
              : `repeating-conic-gradient(from 0deg, ${meta.color} 0deg 7deg, transparent 7deg 30deg)`
          }}
        />
      )}

      {/* Center Stage */}
      <div className="relative z-10 flex flex-col items-center justify-center max-w-md w-full text-center">
        {stage !== 'reveal' && (
          <div className="relative flex flex-col items-center justify-center">
            {/* Rising anime light beam */}
            {(stage === 'rumble' || stage === 'burst') && (
              <div
                className="absolute bottom-8 w-40 h-[520px] rounded-full blur-2xl pointer-events-none animate-drop-beam"
                style={{
                  background: `linear-gradient(to top, ${activeColor}, transparent)`
                }}
              />
            )}

            {/* Burst flash overlay */}
            {stage === 'burst' && (
              <div
                className="fixed inset-0 pointer-events-none animate-drop-flash"
                style={{
                  background: isMythic
                    ? 'radial-gradient(circle, #FFFFFF 0%, #F43F5E 35%, #FBBF24 65%, transparent 90%)'
                    : isLegendaryOrHigher
                    ? 'radial-gradient(circle, #FFFFFF 0%, #FBBF24 45%, transparent 82%)'
                    : `radial-gradient(circle, #FFFFFF 0%, ${activeColor} 40%, transparent 80%)`
                }}
              />
            )}

            {/* Chest Artwork */}
            <div
              className={`relative w-64 h-64 sm:w-72 sm:h-72 rounded-3xl overflow-hidden flex items-center justify-center ${
                stage === 'charge' ? 'animate-chest-charge' : 'animate-chest-rumble'
              }`}
              style={{
                boxShadow: `0 0 ${stage === 'rumble' ? 84 : 42}px ${activeGlow}`
              }}
            >
              <img
                src={getDropChestImage(chest.image_key)}
                alt={chest.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="mt-6 font-display text-3xl font-extrabold uppercase tracking-wider text-[#F5F2EB]">
              {stage === 'charge'
                ? 'Energiya yig‘ilmoqda...'
                : result && isMythic
                ? 'MIFIK NUR PORTLASHI!'
                : result && isLegendaryOrHigher
                ? 'AFSONAVIY YORUG‘LIK!'
                : 'Sanduq ochilmoqda...'}
            </div>
            {result && stage !== 'charge' && (
              <div
                className="mt-1 font-mono text-xs uppercase tracking-[0.28em] font-bold"
                style={{ color: meta.color }}
              >
                {meta.code} · {meta.label}
              </div>
            )}
          </div>
        )}

        {/* Reveal State */}
        {stage === 'reveal' && error && (
          <div className="w-full rounded-2xl bg-[#111318] border border-[#EF4444]/40 p-6 space-y-4">
            <div className="font-display text-3xl font-bold uppercase text-[#FCA5A5]">
              Ochib bo‘lmadi
            </div>
            <p className="text-sm text-[#C4C8D4]">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-3 rounded-lg bg-white/10 hover:bg-white/15 text-[#F5F2EB] text-sm font-bold uppercase"
            >
              Yopish
            </button>
          </div>
        )}

        {stage === 'reveal' && result && !error && (
          <div className="relative w-full animate-drop-card-reveal">
            {/* Radial spark particles */}
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              {particles.map((p) => (
                <span
                  key={p.id}
                  className="absolute rounded-full animate-drop-particle"
                  style={
                    {
                      width: p.size,
                      height: p.size,
                      backgroundColor: isMythic && p.id % 2 === 0 ? '#FBBF24' : meta.color,
                      '--tx': p.tx,
                      '--ty': p.ty
                    } as CSSProperties
                  }
                />
              ))}
            </div>

            <div
              className="relative rounded-2xl bg-[#111318]/95 border p-7 space-y-5 overflow-hidden"
              style={{
                borderColor: meta.border,
                boxShadow: `0 0 ${isMythic ? 90 : isLegendaryOrHigher ? 65 : 36}px ${meta.glow}`
              }}
            >
              {/* Tier Banner */}
              <div className="space-y-1">
                <div
                  className="font-display text-5xl sm:text-6xl font-extrabold leading-none tracking-wider"
                  style={{ color: meta.color }}
                >
                  {meta.code}
                </div>
                <div className="font-mono text-xs uppercase tracking-[0.22em] text-[#C4C8D4]">
                  {meta.label} · {REWARD_TYPE_LABELS[result.reward_type] ?? result.reward_type}
                </div>
              </div>

              {/* Reward Icon Pedestal */}
              <div
                className="mx-auto w-28 h-28 rounded-2xl flex items-center justify-center border"
                style={{
                  backgroundColor: meta.bgTint,
                  borderColor: meta.border,
                  boxShadow: `inset 0 0 28px ${meta.glow}`
                }}
              >
                <RewardTypeIcon type={result.reward_type} color={meta.color} />
              </div>

              {/* Reward Name & Details */}
              <div className="space-y-2">
                <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#F5F2EB] leading-tight">
                  {result.reward_name}
                </h2>
                {result.reward_description && (
                  <p className="text-sm text-[#9398A6] leading-relaxed">
                    {result.reward_description}
                  </p>
                )}
                {result.is_limited && (
                  <div className="font-mono text-[11px] uppercase tracking-wider text-[#FDE047]">
                    Cheklangan kolleksiya buyumi
                  </div>
                )}
              </div>

              {/* Proof line */}
              {result.rng_proof?.algorithm && (
                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-center gap-1.5 text-[11px] font-mono text-[#6E7382]">
                  <Shield className="w-3.5 h-3.5 text-[#22C55E]" />
                  <span className="truncate">
                    {result.rng_proof.algorithm === 'pgcrypto-gen_random_bytes-64bit'
                      ? 'Server CSPRNG bilan tasdiqlangan'
                      : 'Demo ko‘rinish (sinov rejimi)'}
                  </span>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[#F5F2EB] text-xs font-bold uppercase tracking-wider transition-colors"
                >
                  Yopish
                </button>
                {onOpenAgain && (
                  <button
                    type="button"
                    disabled={!canOpenAgain}
                    onClick={onOpenAgain}
                    className="flex-1 py-3 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] disabled:bg-white/[0.06] disabled:text-[#6E7382] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
                  >
                    Yana ochish
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
