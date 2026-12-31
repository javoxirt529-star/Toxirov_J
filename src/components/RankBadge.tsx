import { ChevronRight, Crown } from 'lucide-react';
import { MAX_LEVEL, getRankProgress } from '../levels';
import { useT } from '../i18n';

interface RankBadgeProps {
  level: number;
  variant?: 'compact' | 'showcase';
  onClick?: () => void;
  className?: string;
}

/**
 * Angular dark-fantasy RPG Rank Crest SVG — scales sharply at any DPR.
 * Used on Home (compact hook) and Profile (shareable showcase plaque).
 */
function RankCrest({
  tier,
  accent,
  tierIndex,
  size
}: {
  tier: string;
  accent: string;
  tierIndex: number;
  size: 'sm' | 'lg';
}) {
  const isLg = size === 'lg';
  const dim = isLg ? 68 : 44;
  const textSize =
    tier.length >= 3
      ? isLg
        ? 'text-[17px]'
        : 'text-[11px]'
      : tier.length === 2
      ? isLg
        ? 'text-[22px]'
        : 'text-[13px]'
      : isLg
      ? 'text-[28px]'
      : 'text-[17px]';
  const highTier = tierIndex >= 5;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center select-none"
      style={{ width: dim, height: dim }}
    >
      {/* Subtle colored aura behind shield */}
      <div
        className="absolute inset-1 rounded-xl blur-md opacity-45 pointer-events-none"
        style={{ backgroundColor: accent }}
      />
      <svg
        viewBox="0 0 64 64"
        className="absolute inset-0 w-full h-full drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`crest-bg-${tier}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1B1F2B" />
            <stop offset="55%" stopColor="#0D0F16" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.38" />
          </linearGradient>
        </defs>
        {/* Outer bevel shield */}
        <path
          d="M32 3 L56 12 L52 38 L32 60 L12 38 L8 12 Z"
          fill={`url(#crest-bg-${tier})`}
          stroke={accent}
          strokeWidth={isLg ? '2.6' : '3'}
          strokeLinejoin="round"
        />
        {/* Inner forged trim */}
        <path
          d="M32 9 L49 16 L46 36 L32 52 L18 36 L15 16 Z"
          fill="none"
          stroke={accent}
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>

      {highTier && isLg && (
        <Crown
          className="absolute -top-2 left-1/2 -translate-x-1/2 w-4 h-4 drop-shadow"
          style={{ color: accent, fill: `${accent}44` }}
        />
      )}

      <span
        className={`relative z-10 font-display font-black tracking-tight leading-none ${textSize}`}
        style={{
          color: '#F8FAFC',
          textShadow: `0 0 14px ${accent}, 0 2px 4px rgba(0,0,0,0.9)`
        }}
      >
        {tier}
      </span>
    </div>
  );
}

export function RankBadge({ level, variant = 'compact', onClick, className = '' }: RankBadgeProps) {
  const { t } = useT();
  const rp = getRankProgress(level);
  const accent = rp.current.accent;

  if (variant === 'showcase') {
    return (
      <div
        className={`relative overflow-hidden rounded-2xl border bg-[#0B0D14]/95 p-4 sm:p-5 ${className}`}
        style={{
          borderColor: `${accent}66`,
          boxShadow: `0 12px 36px -14px ${accent}88, inset 0 1px 0 rgba(255,255,255,0.08)`
        }}
      >
        {/* Dramatic diagonal metallic sheen */}
        <div
          className="pointer-events-none absolute -top-12 -right-10 w-44 h-44 rounded-full blur-3xl opacity-25"
          style={{ backgroundColor: accent }}
        />

        <div className="relative z-10 flex items-center gap-4">
          <RankCrest tier={rp.current.tier} accent={accent} tierIndex={rp.tierIndex} size="lg" />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] uppercase tracking-[0.16em]">
              <span className="font-bold" style={{ color: accent }}>
                {t('rank.tierLabel')} {rp.current.tier}
              </span>
              <span className="text-white/25">·</span>
              <span className="text-[#E5E7EB] font-bold tabular-nums">
                LVL {level} <span className="text-[#6E7382]">/ {MAX_LEVEL}</span>
              </span>
            </div>

            <div
              className="font-display text-3xl sm:text-4xl font-black uppercase leading-none tracking-wide break-words"
              style={{
                color: '#F5F2EB',
                textShadow: `0 0 22px ${accent}66`
              }}
            >
              {rp.current.title}
            </div>

            {/* Progress bar to next rank */}
            <div className="pt-1 space-y-1">
              <div className="h-2 rounded-full bg-white/[0.08] border border-white/[0.06] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(8, rp.progressPct)}%`,
                    background: rp.next
                      ? `linear-gradient(90deg, ${accent}, ${rp.next.accent})`
                      : accent,
                    boxShadow: `0 0 12px ${accent}`
                  }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                {rp.next ? (
                  <>
                    <span className="text-[#9398A6] truncate">
                      {t('rank.next')}:{' '}
                      <b style={{ color: rp.next.accent }}>
                        {rp.next.tier} · {rp.next.title}
                      </b>
                    </span>
                    <span className="text-[#F5F2EB] font-bold shrink-0 whitespace-nowrap">
                      {rp.levelsToNext} {t('rank.levelsLeft')}
                    </span>
                  </>
                ) : (
                  <span className="font-bold" style={{ color: accent }}>
                    {t('rank.max')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Compact high-visibility variant for Home hero
  const content = (
    <>
      <RankCrest tier={rp.current.tier} accent={accent} tierIndex={rp.tierIndex} size="sm" />
      <div className="min-w-0 flex-1 space-y-1 text-left">
        <div className="flex items-baseline gap-2 flex-wrap leading-none">
          <span
            className="font-display text-xl sm:text-2xl font-black uppercase tracking-wide"
            style={{
              color: accent,
              textShadow: `0 0 16px ${accent}55`
            }}
          >
            {rp.current.title}
          </span>
          <span className="font-mono text-xs sm:text-[13px] font-bold text-[#F5F2EB] tabular-nums whitespace-nowrap">
            LVL {level}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-white/[0.1] overflow-hidden min-w-[72px] max-w-[180px]">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(10, rp.progressPct)}%`,
                background: rp.next ? `linear-gradient(90deg, ${accent}, ${rp.next.accent})` : accent
              }}
            />
          </div>
          <span className="font-mono text-[10px] sm:text-[11px] text-[#B4B9C6] whitespace-nowrap tabular-nums">
            {rp.next ? `${rp.next.tier} · LVL ${rp.nextMinLevel}` : t('rank.max')}
          </span>
        </div>
      </div>
      {onClick && <ChevronRight className="w-4 h-4 text-[#9398A6] shrink-0" />}
    </>
  );

  const sharedCls = `group relative w-full sm:w-auto sm:min-w-[290px] max-w-full rounded-xl border bg-[#0D1018]/92 px-3 py-2.5 flex items-center gap-3 transition-transform hover:scale-[1.01] ${className}`;
  const sharedStyle = {
    borderColor: `${accent}66`,
    boxShadow: `0 8px 24px -12px ${accent}99, inset 0 1px 0 rgba(255,255,255,0.06)`
  };

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${sharedCls} cursor-pointer`} style={sharedStyle}>
        {content}
      </button>
    );
  }

  return (
    <div className={sharedCls} style={sharedStyle}>
      {content}
    </div>
  );
}
