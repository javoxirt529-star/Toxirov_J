import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function InstallPrompt() {
  const [ev, setEv] = useState<BIPEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setEv(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!ev || dismissed) return null;

  return (
    <div className="mb-4 px-4 py-3 rounded-lg bg-[#171A22] border border-white/[0.08] flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <Download className="w-4 h-4 text-[#FF5C1A] shrink-0" />
        <span className="text-xs text-[#F5F2EB] truncate">Ilovani qurilmangizga o‘rnating — oflayn ham ishlaydi.</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          className="px-3 py-1.5 rounded-md bg-[#FF5C1A] text-[#09090B] text-xs font-bold whitespace-nowrap hover:bg-[#FF7036] transition-colors"
          onClick={async () => {
            try {
              await ev.prompt();
              await ev.userChoice;
            } catch {
              // ignore
            }
            setEv(null);
          }}
        >
          O‘rnatish
        </button>
        <button
          type="button"
          aria-label="Yopish"
          className="p-1 text-[#9398A6] hover:text-[#F5F2EB] transition-colors"
          onClick={() => setDismissed(true)}
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
