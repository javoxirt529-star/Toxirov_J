import { X, ShieldCheck } from 'lucide-react';
import { useT } from '../i18n';

interface Props {
  onClose: () => void;
}

const SECTION_KEYS = [1, 2, 3, 4, 5] as const;

export function Privacy({ onClose }: Props) {
  const { t } = useT();
  return (
    <div className="fixed inset-0 z-[140] bg-black/80 overflow-y-auto p-4 sm:p-8 flex items-start justify-center" onClick={onClose}>
      <div className="w-full max-w-2xl bg-[#111318] border border-white/10 rounded-xl p-5 sm:p-8 my-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#FF5C1A] shrink-0" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#F5F2EB] truncate">
              {t('privacy.title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-2 rounded-lg text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.05] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-6 space-y-5">
          {SECTION_KEYS.map((n) => (
            <section key={n}>
              <h3 className="text-sm font-bold text-[#F5F2EB] mb-1.5">{t(`privacy.s${n}t`)}</h3>
              <p className="text-sm text-[#9398A6] leading-relaxed">{t(`privacy.s${n}b`)}</p>
            </section>
          ))}
        </div>

        <div className="pt-5 border-t border-white/[0.08] flex items-center justify-between gap-3">
          <span className="text-xs font-mono text-[#6E7382]">{t('privacy.updated')}</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-lg bg-[#FF5C1A] text-[#09090B] text-sm font-bold hover:bg-[#FF7036] transition-colors cursor-pointer"
          >
            {t('common.back')}
          </button>
        </div>
      </div>
    </div>
  );
}
