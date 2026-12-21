import { Info, ShieldCheck, X } from 'lucide-react';
import {
  DROP_RARITIES,
  DROP_RARITY_ORDER,
  REWARD_TYPE_LABELS,
  computeRarityOdds,
  type DropConfig
} from '../lib/drops';

interface Props {
  chest: DropConfig;
  onClose: () => void;
}

export function DropOddsModal({ chest, onClose }: Props) {
  const odds = computeRarityOdds(chest.rarity_weights, chest.rewards);
  const sortedRewards = [...chest.rewards]
    .filter((r) => r.active !== false)
    .sort((a, b) => DROP_RARITIES[b.rarity].intensity - DROP_RARITIES[a.rarity].intensity);

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/80 flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Drop ehtimolliklari"
    >
      <div
        className="w-full max-w-xl bg-[#111318] border border-white/12 rounded-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h3 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] leading-none">
              {chest.name}
            </h3>
            <p className="text-xs font-mono text-[#9398A6] mt-1">
              Ochiq ehtimolliklar jadvali (server tomonidan hisoblangan)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Yopish"
            className="p-2 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Rarity Percentage Breakdown */}
          <div className="space-y-2.5">
            {DROP_RARITY_ORDER.map((tier) => {
              const meta = DROP_RARITIES[tier];
              const pct = odds[tier];
              if (pct <= 0) return null;
              return (
                <div key={tier} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold" style={{ color: meta.color }}>
                      {meta.code} · {meta.label} ({meta.labelUz})
                    </span>
                    <span className="text-[#F5F2EB] font-bold tabular-nums">{pct.toFixed(2)}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(1.5, Math.min(100, pct))}%`,
                        backgroundColor: meta.color
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Reward Pool List */}
          <div className="pt-4 border-t border-white/[0.08] space-y-2">
            <div className="text-xs font-mono uppercase tracking-wider text-[#9398A6]">
              Mumkin bo‘lgan mukofotlar ({sortedRewards.length})
            </div>
            <div className="divide-y divide-white/[0.05] rounded-xl bg-[#0D0E12] border border-white/[0.07] max-h-60 overflow-y-auto">
              {sortedRewards.map((rw) => {
                const meta = DROP_RARITIES[rw.rarity];
                return (
                  <div key={rw.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F5F2EB] truncate">
                        {rw.name}
                      </div>
                      <div className="text-[11px] font-mono text-[#6E7382]">
                        {REWARD_TYPE_LABELS[rw.reward_type] ?? rw.reward_type}
                        {rw.is_limited ? ' · Cheklangan kolleksiya' : ''}
                      </div>
                    </div>
                    <span
                      className="font-mono text-xs font-bold shrink-0"
                      style={{ color: meta.color }}
                    >
                      {meta.code} · {meta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Fairness & Compliance Notice */}
          <div className="rounded-xl bg-[#0D0E12] border border-white/[0.08] p-4 space-y-2 text-xs text-[#9398A6] leading-relaxed">
            <div className="flex items-center gap-2 text-[#4ADE80] font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Kriptografik xavfsiz server RNG
            </div>
            <p>
              Natija faqat server tomonida <span className="font-mono text-[#C4C8D4]">pgcrypto</span> orqali
              tasodifiy aniqlanadi va brauzerdan o‘zgartirib bo‘lmaydi. Har bir ochilish tarixda saqlanadi.
            </p>
            <div className="flex items-start gap-2 pt-1 text-[#FDE047]">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Pullik tasodifiy sanduqlar faqat 18+ (yoki ota-ona roziligi bilan 16+) foydalanuvchilar uchun.
                Istasangiz “Do‘kon” va “Skinlar” bo‘limidan buyumlarni to‘g‘ridan-to‘g‘ri kafolatlangan narxda xarid qilishingiz mumkin.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
