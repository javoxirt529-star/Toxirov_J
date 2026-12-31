import { useEffect } from 'react';
import { Crown, Sparkles, X } from 'lucide-react';
import { getRankProgress } from '../levels';
import { playLevelUp } from '../lib/sound';
import { playCoachCue } from '../lib/coachAudio';
import { useT } from '../i18n';

interface Props {
  level: number;
  previousTier: string;
  onClose: () => void;
}

export function RankUpOverlay({ level, previousTier, onClose }: Props) {
  const { t } = useT();
  const rp = getRankProgress(level);
  const accent = rp.current.accent;

  useEffect(() => {
    playLevelUp();
    playCoachCue('rank_up', { force: true });
    const timer = window.setTimeout(onClose, 7500);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-[#050609]/92 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      {/* Dramatic radial pulse burst */}
      <div
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full blur-[90px] opacity-40 animate-pulse"
        style={{ backgroundColor: accent }}
      />

      <div
        className="relative z-10 w-full max-w-sm rounded-3xl border bg-[#0E111A]/95 p-6 sm:p-8 text-center space-y-5 shadow-2xl overflow-hidden"
        style={{
          borderColor: `${accent}88`,
          boxShadow: `0 0 80px -10px ${accent}99, inset 0 1px 0 rgba(255,255,255,0.16)`
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 w-9 h-9 rounded-full border border-white/15 bg-black/40 text-[#9CA3AF] hover:text-white flex items-center justify-center cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="inline-flex items-center gap-1.5 font-mono text-xs font-extrabold uppercase tracking-[0.22em]" style={{ color: accent }}>
          <Sparkles className="w-4 h-4" />
          <span>{t('viral.rankUpTitle')}</span>
        </div>

        {/* Forged Rank Crest Zoom */}
        <div className="relative mx-auto w-32 h-32 flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full blur-xl opacity-60 animate-ping"
            style={{ backgroundColor: `${accent}55`, animationDuration: '2.2s' }}
          />
          <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]">
            <defs>
              <linearGradient id="rankup-shield" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1F2433" />
                <stop offset="55%" stopColor="#0C0F18" />
                <stop offset="100%" stopColor={accent} stopOpacity="0.55" />
              </linearGradient>
            </defs>
            <path
              d="M32 3 L56 12 L52 38 L32 60 L12 38 L8 12 Z"
              fill="url(#rankup-shield)"
              stroke={accent}
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <path
              d="M32 9 L49 16 L46 36 L32 52 L18 36 L15 16 Z"
              fill="none"
              stroke={accent}
              strokeOpacity="0.6"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
          <Crown
            className="absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7"
            style={{ color: '#FDE047', fill: '#EAB30855' }}
          />
          <span
            className="relative z-10 font-display text-5xl font-black text-[#F8FAFC] leading-none"
            style={{ textShadow: `0 0 24px ${accent}` }}
          >
            {rp.current.tier}
          </span>
        </div>

        <div className="space-y-1">
          <div className="font-mono text-xs text-[#9CA3AF] tracking-wider">
            {previousTier} → <b style={{ color: accent }}>{rp.current.tier}</b> · LVL {level}
          </div>
          <h2
            className="font-display text-4xl sm:text-5xl font-black uppercase tracking-wide text-[#F5F2EB] leading-none"
            style={{ textShadow: `0 0 28px ${accent}88` }}
          >
            {rp.current.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-xl font-display text-2xl font-extrabold uppercase tracking-wider text-[#09090B] cursor-pointer hover:brightness-110 transition-all"
          style={{ backgroundColor: accent }}
        >
          {t('viral.rankUpContinue')}
        </button>
      </div>
    </div>
  );
}
