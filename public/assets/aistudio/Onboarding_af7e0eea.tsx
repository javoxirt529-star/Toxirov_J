import { useState } from 'react';
import { useT } from '../i18n';
import { markOnboardingSeen } from '../lib/settings';

interface Props {
  onClose: () => void;
}

const STEPS = [
  { emoji: '📷', titleKey: 'onboarding.step1.title', descKey: 'onboarding.step1.desc' },
  { emoji: '📱', titleKey: 'onboarding.step2.title', descKey: 'onboarding.step2.desc' },
  { emoji: '⚔️', titleKey: 'onboarding.step3.title', descKey: 'onboarding.step3.desc' }
];

export function Onboarding({ onClose }: Props) {
  const { t } = useT();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const s = STEPS[step];

  function next() {
    if (last) {
      markOnboardingSeen();
      onClose();
    } else {
      setStep((x) => x + 1);
    }
  }

  function skip() {
    markOnboardingSeen();
    onClose();
  }

  return (
    <div className="setup-wrap" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 200, placeItems: 'center', padding: 20 }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <div style={{ fontSize: 72, marginBottom: 16 }}>{s.emoji}</div>
        <h2 style={{ fontWeight: 800, fontSize: 20, marginBottom: 10 }}>{t(s.titleKey)}</h2>
        <p className="text-dim small" style={{ lineHeight: 1.6, marginBottom: 24 }}>{t(s.descKey)}</p>

        <div className="row center" style={{ gap: 6, marginBottom: 20 }}>
          {STEPS.map((_, i) => (
            <div
              key={i}
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: i === step ? 'var(--orange)' : 'rgba(255,255,255,0.15)'
              }}
            />
          ))}
        </div>

        <div className="row">
          <button className="btn btn-ghost flex-1" onClick={skip}>{t('common.skip')}</button>
          <button className="btn btn-primary flex-1" onClick={next}>
            {last ? t('common.start') : t('common.next')}
          </button>
        </div>
      </div>
    </div>
  );
}
