import { Lock, CheckCircle2, Swords, Crown } from 'lucide-react';
import type { Boss } from '../levels';
import { isBossUnlocked, getDifficulty, getBossArtworkUrl, getRealm } from '../levels';
import { useT } from '../i18n';

interface Props {
  boss: Boss;
  completed: boolean;
  level: number;
  completedIds?: number[];
  onClick?: () => void;
}

export function BossCard({ boss, completed, level, completedIds = [], onClick }: Props) {
  const { t } = useT();
  const unlocked = isBossUnlocked(boss, level, completedIds);
  const diff = getDifficulty(boss.difficulty);
  const art = getBossArtworkUrl(boss.artKey);
  const realm = getRealm(boss.realmId);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!unlocked}
      className={`group relative text-left rounded-xl overflow-hidden border transition-all duration-200 flex flex-col ${
        unlocked
          ? completed
            ? 'bg-[#111318] border-[#22C55E]/35 hover:border-[#22C55E]/70 cursor-pointer hover:-translate-y-0.5'
            : boss.isRealmBoss
            ? 'bg-[#141118] border-[#EAB308]/45 hover:border-[#EAB308] cursor-pointer hover:-translate-y-0.5 shadow-lg shadow-[#EAB308]/10'
            : 'bg-[#111318] border-white/[0.08] hover:border-[#FF5C1A]/60 cursor-pointer hover:-translate-y-0.5'
          : 'bg-[#0D0E12] border-white/[0.05] opacity-60 cursor-not-allowed'
      }`}
    >
      {/* Artwork Stage */}
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#171A22]">
        <img
          src={art}
          alt={boss.name}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-top transition-transform duration-300 ${
            unlocked ? 'group-hover:scale-105' : 'grayscale contrast-90 brightness-50'
          }`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#111318] via-[#111318]/20 to-transparent" />

        {/* Corner State Indicator */}
        {!unlocked && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#09090B]/90 border border-white/10 text-xs font-mono font-semibold text-[#F5F2EB]">
              <Lock className="w-3.5 h-3.5 text-[#9398A6]" />
              LVL {boss.unlockLevel}
            </div>
          </div>
        )}
        {boss.isRealmBoss && unlocked && !completed && (
          <div className="absolute top-3 left-3 flex items-center gap-1 px-2 py-1 rounded bg-[#09090B]/85 border border-[#EAB308]/50 text-[#FDE047] text-[10px] font-bold uppercase tracking-wider">
            <Crown className="w-3 h-3" />
            {t('bossCard.realmBoss')}
          </div>
        )}
        {unlocked && completed && (
          <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-1 rounded bg-[#09090B]/85 text-[#22C55E] text-[11px] font-semibold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {t('bossCard.defeated')}
          </div>
        )}

        <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider" style={{ color: diff.color }}>
            {diff.label}
          </span>
          <span className="font-mono text-[11px] font-bold tabular-nums" style={{ color: realm.accent }}>
            {boss.realmId}-{boss.stage}
          </span>
        </div>
      </div>

      {/* Info Body */}
      <div className="p-4 flex flex-col gap-2 flex-1">
        <div>
          <div className="font-display text-2xl font-bold uppercase text-[#F5F2EB] leading-none truncate">
            {boss.name}
          </div>
          <div className="text-[11px] text-[#9398A6] mt-1 truncate">{boss.title}</div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-[#9398A6] tabular-nums">
          <span>HP {boss.hp}</span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span>{boss.timeLimit}s</span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className="text-[#FF8047]">+{boss.xp} XP</span>
        </div>

        <div className="mt-auto pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
          <span className="text-[#EAB308] font-mono font-semibold tabular-nums">+{boss.reward} YADRO</span>
          {unlocked ? (
            <span className={`inline-flex items-center gap-1 font-semibold ${completed ? 'text-[#22C55E]' : 'text-[#FF5C1A] group-hover:translate-x-0.5 transition-transform'}`}>
              <Swords className="w-3.5 h-3.5" />
              {completed ? t('bossCard.practice') : t('bossCard.fight')}
            </span>
          ) : (
            <span className="text-[#6B7080] font-medium">{t('bossCard.locked')}</span>
          )}
        </div>
      </div>
    </button>
  );
}
