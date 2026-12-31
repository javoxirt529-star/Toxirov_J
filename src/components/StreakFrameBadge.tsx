import { Flame, Lock, ShieldCheck } from 'lucide-react';
import {
  STREAK_FRAMES,
  getNextStreakFrame,
  getUnlockedStreakFrame
} from '../lib/viralFeatures';
import { useT } from '../i18n';

interface Props {
  bestStreak: number;
}

export function StreakFrameShowcase({ bestStreak }: Props) {
  const { t, lang } = useT();
  const active = getUnlockedStreakFrame(bestStreak);
  const next = getNextStreakFrame(bestStreak);

  return (
    <section className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-[#EAB308] shrink-0" />
          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-none truncate">
            {t('viral.streakFramesTitle')}
          </h2>
        </div>
        <span className="font-mono text-xs text-[#FDE047] font-bold tabular-nums whitespace-nowrap">
          {bestStreak} / 100 {t('home.day')}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {STREAK_FRAMES.map((frame) => {
          const unlocked = bestStreak >= frame.days;
          const isCurrent = active?.id === frame.id;
          const title = lang === 'ru' ? frame.titleRu : lang === 'en' ? frame.titleEn : frame.titleUz;
          const label = lang === 'ru' ? frame.labelRu : lang === 'en' ? frame.labelEn : frame.labelUz;

          return (
            <div
              key={frame.id}
              className={`rounded-xl border p-3 text-center space-y-2 transition-transform ${
                isCurrent ? 'bg-[#171A24] scale-[1.02]' : unlocked ? 'bg-[#131620]' : 'bg-[#0C0D12] opacity-70'
              }`}
              style={{
                borderColor: unlocked ? `${frame.ringColor}99` : 'rgba(255,255,255,0.08)',
                boxShadow: unlocked ? `0 8px 24px -14px ${frame.glowColor}` : undefined
              }}
            >
              <div
                className="mx-auto w-11 h-11 rounded-full flex items-center justify-center relative"
                style={{
                  border: `3px solid ${unlocked ? frame.ringColor : '#3F4454'}`,
                  boxShadow: unlocked ? `0 0 16px ${frame.glowColor}` : undefined
                }}
              >
                {unlocked ? (
                  <ShieldCheck className="w-5 h-5" style={{ color: frame.ringColor }} />
                ) : (
                  <Lock className="w-4 h-4 text-[#6E7382]" />
                )}
              </div>
              <div className="font-mono text-[11px] font-bold" style={{ color: unlocked ? frame.ringColor : '#9398A6' }}>
                {label}
              </div>
              <div className="text-[11px] font-semibold text-[#E5E7EB] leading-tight">
                {title}
              </div>
            </div>
          );
        })}
      </div>

      {next && (
        <div className="text-xs font-mono text-[#9398A6]">
          {t('viral.nextFrameHint')}{' '}
          <b style={{ color: next.ringColor }}>
            {next.days - bestStreak} {t('home.day')}
          </b>{' '}
          ({lang === 'ru' ? next.titleRu : lang === 'en' ? next.titleEn : next.titleUz})
        </div>
      )}
    </section>
  );
}
