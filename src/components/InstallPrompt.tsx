import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useT } from '../i18n';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

export function InstallPrompt() {
  const { t } = useT();
  const [ev, setEv] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setEv(e as BIPEvent);
    };
    const handleAppInstalled = () => {
      setInstalled(true);
      setEv(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  if (installed || dismissed) return null;

  if (ev) {
    return (
      <div className="mb-4 px-4 py-3 rounded-lg bg-[#171A22] border border-white/[0.08] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Download className="w-4 h-4 text-[#FF5C1A] shrink-0" />
          <span className="text-xs text-[#F5F2EB] truncate">{t('pwa.installBanner')}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            className="px-3 py-1.5 rounded-md bg-[#FF5C1A] text-[#09090B] text-xs font-bold whitespace-nowrap hover:bg-[#FF7036] transition-colors"
            onClick={async () => {
              try {
                await ev.prompt();
                const res = await ev.userChoice;
                if (res.outcome === 'accepted') setInstalled(true);
              } catch {
                // ignore cancelled prompt
              }
              setEv(null);
            }}
          >
            {t('pwa.installBtn')}
          </button>
          <button
            type="button"
            aria-label={t('common.close')}
            className="p-1 text-[#9398A6] hover:text-[#F5F2EB] transition-colors"
            onClick={() => setDismissed(true)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div className="mb-4 px-4 py-3 rounded-lg bg-[#171A22] border border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Share className="w-4 h-4 text-[#FF5C1A] shrink-0" />
            <span className="text-xs text-[#F5F2EB] truncate">{t('pwa.installBanner')}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowIOSGuide(true)}
              className="px-3 py-1.5 rounded-md border border-white/15 text-[#F5F2EB] text-xs font-bold whitespace-nowrap hover:bg-white/[0.06] transition-colors"
            >
              {t('pwa.iosBtn')}
            </button>
            <button
              type="button"
              aria-label={t('common.close')}
              className="p-1 text-[#9398A6] hover:text-[#F5F2EB] transition-colors"
              onClick={() => setDismissed(true)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl bg-[#111318] border border-white/[0.1] p-6 space-y-4">
              <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB]">
                {t('pwa.iosTitle')}
              </h3>
              <ol className="space-y-2 text-sm text-[#C4C8D4] list-decimal list-inside">
                <li>{t('pwa.iosStep1')}</li>
                <li>{t('pwa.iosStep2')}</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold uppercase tracking-wider transition-colors"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
