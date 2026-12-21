import { useEffect, useRef } from 'react';
import { Check, ChevronLeft, ChevronRight, Lock, Sparkles, Star } from 'lucide-react';
import { CurrencyIcon } from './CurrencyIcon';

export interface Reward {
  level: number;
  free_currency: number;
  premium_currency: number;
  free_item_id: number | null;
  premium_item_id: number | null;
  is_milestone: boolean;
  milestone_name: string | null;
  reward_tier: string;
}

interface Props {
  rewards: Reward[];
  currentLevel: number;
  claimedMilestones: number[];
  claimedLevels: number[];
  isPremium: boolean;
  track: 'free' | 'premium';
  onClaim: (level: number, isMilestone: boolean) => void;
  claiming: number | null;
}

const TIER_BORDER: Record<string, string> = {
  common: 'border-white/[0.08]',
  rare: 'border-[#3B82F6]/35',
  epic: 'border-[#A855F7]/40',
  legendary: 'border-[#EAB308]/45',
  mythic: 'border-[#EC4899]/55'
};

const TIER_TEXT: Record<string, string> = {
  common: 'text-[#9398A6]',
  rare: 'text-[#60A5FA]',
  epic: 'text-[#C084FC]',
  legendary: 'text-[#FACC15]',
  mythic: 'text-[#F472B6]'
};

export function BattlePassTrack({
  rewards,
  currentLevel,
  claimedMilestones,
  claimedLevels,
  isPremium,
  track,
  onClaim,
  claiming
}: Props) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  // Smoothly scroll horizontally to current level when visible slice changes
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const idx = rewards.findIndex((r) => r.level === currentLevel);
    if (idx >= 0) {
      const targetLeft = Math.max(0, idx * 164 - el.clientWidth / 2 + 80);
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      el.scrollTo({ left: 0, behavior: 'smooth' });
    }
  }, [currentLevel, rewards]);

  function scrollByDir(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 640, behavior: 'smooth' });
  }

  return (
    <div className="relative group">
      {/* Left / Right horizontal scroll arrows */}
      <button
        type="button"
        onClick={() => scrollByDir(-1)}
        aria-label="Chapga surish"
        className="hidden sm:flex absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#111318]/95 border border-white/15 items-center justify-center text-[#F5F2EB] hover:border-[#FF5C1A] hover:text-[#FF5C1A] shadow-xl transition-colors"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => scrollByDir(1)}
        aria-label="O‘ngga surish"
        className="hidden sm:flex absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-[#111318]/95 border border-white/15 items-center justify-center text-[#F5F2EB] hover:border-[#FF5C1A] hover:text-[#FF5C1A] shadow-xl transition-colors"
      >
        <ChevronRight className="w-5 h-5" />
      </button>

      {/* Horizontal scrolling Battle Pass rail */}
      <div
        ref={scrollerRef}
        data-testid="bp-horizontal-track"
        className="flex flex-row overflow-x-auto snap-x snap-mandatory gap-3 pb-4 pt-2 px-1 scroll-smooth"
        style={{ scrollbarWidth: 'thin', scrollbarColor: '#FF5C1A #111318' }}
      >
        {rewards.map((r, idx) => {
          const unlocked = currentLevel >= r.level && (track === 'free' || isPremium);
          const claimed = r.is_milestone
            ? claimedMilestones.includes(r.level)
            : claimedLevels.includes(r.level);
          const amount = track === 'free' ? r.free_currency : r.premium_currency;
          const itemId = track === 'free' ? r.free_item_id : r.premium_item_id;
          const hasReward = amount > 0 || itemId !== null;
          const canClaim = unlocked && !claimed && hasReward;
          const isCurrent = r.level === currentLevel;
          const isBusy = claiming === r.level;
          const tierKey = (r.reward_tier || 'common').toLowerCase();
          const tierBorder = TIER_BORDER[tierKey] ?? TIER_BORDER.common;
          const tierText = TIER_TEXT[tierKey] ?? TIER_TEXT.common;
          const railActive = currentLevel >= r.level;

          return (
            <div key={`${track}-${r.level}`} className="relative flex flex-col w-[152px] shrink-0 snap-start">
              {/* Connecting horizontal level rail */}
              <div className="relative h-6 flex items-center mb-2">
                {idx > 0 && (
                  <div
                    className={`absolute left-[-12px] right-1/2 h-1 rounded-full ${
                      railActive ? 'bg-[#FF5C1A]' : 'bg-white/[0.08]'
                    }`}
                  />
                )}
                {idx < rewards.length - 1 && (
                  <div
                    className={`absolute left-1/2 right-0 h-1 rounded-full ${
                      currentLevel > r.level ? 'bg-[#FF5C1A]' : 'bg-white/[0.08]'
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 mx-auto font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full border ${
                    isCurrent
                      ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                      : claimed
                      ? 'bg-[#122017] border-[#22C55E]/40 text-[#4ADE80]'
                      : railActive
                      ? 'bg-[#1F1713] border-[#FF5C1A]/50 text-[#FF8047]'
                      : 'bg-[#111318] border-white/[0.1] text-[#6E7382]'
                  }`}
                >
                  {r.level}
                </span>
              </div>

              {/* Tier Card */}
              <button
                type="button"
                disabled={!canClaim || isBusy}
                onClick={() => canClaim && onClaim(r.level, r.is_milestone)}
                className={`relative flex flex-col items-center justify-between p-4 rounded-2xl border text-center transition-all min-h-[178px] ${
                  canClaim
                    ? 'bg-[#1B1612] border-[#FF5C1A] hover:bg-[#231B15] cursor-pointer shadow-lg shadow-[#FF5C1A]/10'
                    : claimed
                    ? 'bg-[#121614] border-[#22C55E]/30 opacity-85'
                    : isCurrent
                    ? 'bg-[#171A22] border-[#FF5C1A]/60'
                    : `bg-[#111318] ${tierBorder} ${!unlocked ? 'opacity-65' : ''}`
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-mono uppercase">
                  <span className={tierText}>{tierKey}</span>
                  {r.is_milestone && (
                    <Star
                      className={`w-3.5 h-3.5 ${tierKey === 'mythic' ? 'text-[#EC4899]' : 'text-[#EAB308]'}`}
                      fill="currentColor"
                    />
                  )}
                </div>

                <div className="my-2 flex flex-col items-center gap-2">
                  {itemId ? (
                    <div className="w-12 h-12 rounded-xl bg-[#EC4899]/15 border border-[#EC4899]/40 flex items-center justify-center text-[#F472B6]">
                      <Sparkles className="w-6 h-6" />
                    </div>
                  ) : (
                    <div
                      className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                        canClaim ? 'bg-[#FF5C1A]/18' : 'bg-white/[0.04]'
                      }`}
                    >
                      <CurrencyIcon size={28} />
                    </div>
                  )}

                  <div className={`font-mono text-base font-bold tabular-nums leading-none ${tierText}`}>
                    {itemId ? 'MYTHIC SKIN' : amount > 0 ? `+${amount}` : '—'}
                  </div>
                  {r.milestone_name && (
                    <span className="text-[11px] font-medium text-[#E5E7EB] leading-tight line-clamp-1">
                      {r.milestone_name}
                    </span>
                  )}
                </div>

                <div className="w-full text-[11px] font-mono leading-none pt-2 border-t border-white/[0.06]">
                  {claimed ? (
                    <span className="inline-flex items-center gap-1 text-[#4ADE80] font-semibold">
                      <Check className="w-3 h-3" /> Olindi
                    </span>
                  ) : canClaim ? (
                    <span className="text-[#FF8047] font-bold uppercase">
                      {isBusy ? '...' : 'Olish'}
                    </span>
                  ) : track === 'premium' && !isPremium ? (
                    <span className="inline-flex items-center gap-1 text-[#9398A6]">
                      <Lock className="w-3 h-3" /> Premium
                    </span>
                  ) : !unlocked ? (
                    <span className="inline-flex items-center gap-1 text-[#6E7382]">
                      <Lock className="w-3 h-3" /> {r.level}-lvl
                    </span>
                  ) : (
                    <span className="text-[#6E7382]">—</span>
                  )}
                </div>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
