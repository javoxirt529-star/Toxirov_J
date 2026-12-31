import { Activity, Flame, Trophy, Zap } from 'lucide-react';
import {
  buildHeatmap90Days,
  countActiveDays,
  loadViralActivity
} from '../lib/viralFeatures';
import { useT } from '../i18n';

interface Props {
  userId: string;
  bestStreak: number;
}

const LEVEL_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-white/[0.05] border-white/[0.04]',
  1: 'bg-[#FF5C1A]/25 border-[#FF5C1A]/30',
  2: 'bg-[#FF5C1A]/50 border-[#FF5C1A]/60',
  3: 'bg-[#FF5C1A]/80 border-[#FF7036]',
  4: 'bg-[#EAB308] border-[#FDE047]'
};

export function ActivityHeatmap({ userId, bestStreak }: Props) {
  const { t } = useT();
  const store = loadViralActivity(userId);
  const days = buildHeatmap90Days(store.dailyReps);
  const activeDays = countActiveDays(days);
  const total90 = days.reduce((sum, d) => sum + d.reps, 0);

  return (
    <section className="rounded-2xl bg-[#111318] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Activity className="w-4 h-4 text-[#FF5C1A] shrink-0" />
          <h2 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-none truncate">
            {t('viral.heatmapTitle')}
          </h2>
        </div>
        <span className="font-mono text-xs text-[#9398A6] tabular-nums whitespace-nowrap">
          {activeDays} / 90 {t('viral.activeDays')} · {total90.toLocaleString()} rep
        </span>
      </div>

      {/* 90-day GitHub-style ember grid */}
      <div className="overflow-x-auto no-scrollbar pb-1">
        <div className="grid grid-flow-col grid-rows-6 gap-1.5 w-max min-w-full">
          {days.map((day) => (
            <div
              key={day.date}
              title={`${day.date}: ${day.reps} push-up`}
              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-[3px] border transition-transform hover:scale-125 ${LEVEL_COLORS[day.level]}`}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono text-[#6E7382]">
        <span>{t('viral.heatmapHint')}</span>
        <div className="flex items-center gap-1">
          <span>0</span>
          {([0, 1, 2, 3, 4] as const).map((lv) => (
            <span key={lv} className={`w-2.5 h-2.5 rounded-[2px] border ${LEVEL_COLORS[lv]}`} />
          ))}
          <span>80+</span>
        </div>
      </div>

      {/* Personal Records Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/[0.06]">
        {[
          { icon: Zap, label: t('viral.recBestRun'), value: `${store.bestSingleRunReps} rep`, color: '#FF8047' },
          { icon: Flame, label: t('viral.recBestStreak'), value: `${bestStreak} ${t('home.day')}`, color: '#FDE047' },
          { icon: Trophy, label: t('viral.recSurvival'), value: `${t('viral.waveShort')} ${store.bestSurvivalWave}`, color: '#38BDF8' },
          { icon: Activity, label: t('viral.recCombo'), value: `${store.bestCombo}x`, color: '#4ADE80' }
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="rounded-xl bg-[#0D0E12] border border-white/[0.06] p-3 min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#9398A6] truncate">
              <Icon className="w-3.5 h-3.5 shrink-0" style={{ color }} />
              <span className="truncate">{label}</span>
            </div>
            <div className="font-display text-xl sm:text-2xl font-extrabold text-[#F5F2EB] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
              {value}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
