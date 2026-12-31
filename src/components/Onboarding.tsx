import { useState } from 'react';
import { Camera, ShieldCheck, Swords, ChevronRight } from 'lucide-react';
import { useT } from '../i18n';
import { markOnboardingSeen } from '../lib/settings';

interface Props {
  onClose: () => void;
}

const STEPS = [
  { Icon: Camera, titleKey: 'onboarding.step1.title', descKey: 'onboarding.step1.desc' },
  { Icon: ShieldCheck, titleKey: 'onboarding.step2.title', descKey: 'onboarding.step2.desc' },
  { Icon: Swords, titleKey: 'onboarding.step3.title', descKey: 'onboarding.step3.desc' }
];

export function Onboarding({ onClose }: Props) {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const { Icon, titleKey, descKey } = STEPS[step];

  function finish() {
    markOnboardingSeen();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[150] bg-black/80 flex items-center justify-center p-4">
      <div className="max-w-md w-full max-h-[90dvh] overflow-y-auto bg-[#111318] border border-white/10 rounded-xl p-6 sm:p-8 text-center">
        <div className="w-14 h-14 mx-auto mb-5 rounded-xl bg-[#FF5C1A]/12 border border-[#FF5C1A]/30 flex items-center justify-center text-[#FF5C1A]">
          <Icon className="w-7 h-7" />
        </div>
        <div className="text-xs font-mono text-[#9398A6] mb-2">
          0{step + 1} / 0{STEPS.length}
        </div>
        <h2 className="font-display text-3xl font-bold uppercase text-[#F5F2EB] mb-3">{t(titleKey)}</h2>
        <p className="text-sm text-[#9398A6] leading-relaxed mb-7">{t(descKey)}</p>

        <div className="flex items-center justify-center gap-2 mb-7">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className={`h-1 rounded-full transition-all ${i === step ? 'w-7 bg-[#FF5C1A]' : 'w-2 bg-white/15'}`}
            />
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={finish}
            className="flex-1 py-2.5 px-4 rounded-lg border border-white/10 text-sm font-medium text-[#9398A6] hover:text-[#F5F2EB] hover:border-white/20 transition-colors whitespace-nowrap"
          >
            {t('common.skip')}
          </button>
          <button
            type="button"
            onClick={() => (last ? finish() : setStep((x) => x + 1))}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold transition-colors whitespace-nowrap"
          >
            {last ? t('common.start') : t('common.next')}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
