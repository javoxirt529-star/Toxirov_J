import { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Crown,
  Flame,
  Lock,
  Shield,
  Star,
  Swords,
  Target,
  Trophy,
  Zap
} from 'lucide-react';
import type { Profile } from '../App';
import { ACHIEVEMENTS } from '../achievements';
import { fetchUserAchievements } from '../lib/data';
import { getLevelInfo } from '../levels';

interface Props {
  profile: Profile;
}

const ICONS: Record<string, typeof Trophy> = {
  target: Target,
  swords: Swords,
  flame: Flame,
  zap: Zap,
  crown: Crown,
  star: Star,
  trophy: Trophy,
  shield: Shield,
  calendar: Calendar
};

const CATEGORIES = [
  { id: 'all', label: 'Barchasi' },
  { id: 'pushups', label: 'Push-up' },
  { id: 'bosses', label: 'Bosslar' },
  { id: 'level', label: 'Daraja' },
  { id: 'streak', label: 'Seriya' }
] as const;

export function Achievements({ profile }: Props) {
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [cat, setCat] = useState<string>('all');

  useEffect(() => {
    fetchUserAchievements().then(setUnlockedIds).catch(() => {});
  }, [profile.pushups, profile.completed.length, profile.xp]);

  const lvl = getLevelInfo(profile.xp).level;
  const visible = cat === 'all' ? ACHIEVEMENTS : ACHIEVEMENTS.filter((a) => a.category === cat);
  const unlockedCount = ACHIEVEMENTS.filter((a) => unlockedIds.includes(a.id)).length;

  function progressFor(category: string, req: number): number {
    if (category === 'pushups') return Math.min(req, profile.pushups);
    if (category === 'bosses') return Math.min(req, profile.completed.length);
    if (category === 'level') return Math.min(req, lvl);
    return Math.min(req, profile.best_streak);
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase text-[#F5F2EB] leading-none">
            Yutuqlar
          </h1>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 font-mono tabular-nums">
            {unlockedCount} / {ACHIEVEMENTS.length} ochilgan
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#111318] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`px-2.5 sm:px-3 py-1.5 rounded-md text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                cat === c.id ? 'bg-[#FF5C1A] text-[#09090B]' : 'text-[#9398A6] hover:text-[#F5F2EB]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {visible.map((a) => {
          const unlocked = unlockedIds.includes(a.id);
          const Icon = ICONS[a.icon] ?? Trophy;
          const prog = progressFor(a.category, a.requirement);
          const pct = Math.min(100, (prog / Math.max(1, a.requirement)) * 100);

          return (
            <div
              key={a.id}
              className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-3 sm:gap-4 transition-colors ${
                unlocked ? 'bg-[#151410] border-[#EAB308]/40' : 'bg-[#111318] border-white/[0.08]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center border shrink-0 ${
                    unlocked
                      ? 'bg-[#EAB308]/15 border-[#EAB308]/40 text-[#EAB308]'
                      : 'bg-[#171A22] border-white/[0.08] text-[#6E7382]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <span className="font-mono text-xs font-bold text-[#FF8047] tabular-nums whitespace-nowrap">
                  +{a.rewardXp} XP
                </span>
              </div>

              <div>
                <h3 className="font-display text-xl sm:text-2xl font-bold uppercase text-[#F5F2EB] leading-tight">
                  {a.title}
                </h3>
                <p className="text-xs text-[#9398A6] mt-1">{a.description}</p>
              </div>

              <div className="mt-auto space-y-1.5">
                <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-[#9398A6]">
                    {prog} / {a.requirement}
                  </span>
                  {unlocked ? (
                    <span className="inline-flex items-center gap-1 text-[#4ADE80] font-semibold">
                      <Check className="w-3 h-3" /> Ochilgan
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[#6E7382]">
                      <Lock className="w-3 h-3" /> Qulflangan
                    </span>
                  )}
                </div>
                <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${unlocked ? 'bg-[#EAB308]' : 'bg-[#FF5C1A]'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
