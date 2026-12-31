import { useState } from 'react';
import { Copy, Link2, Share2, Swords, X } from 'lucide-react';
import type { Profile } from '../App';
import { buildChallengeShareUrl } from '../lib/viralFeatures';
import { telegramShareUrl } from '../lib/telegram';
import { useToast } from './Toast';
import { useT } from '../i18n';

interface Props {
  profile: Profile;
  defaultReps?: number;
  onClose: () => void;
  onStartSelf?: (reps: number, timeSec: number) => void;
}

export function LinkChallengeModal({ profile, defaultReps = 25, onClose, onStartSelf }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [reps, setReps] = useState(Math.max(5, Math.min(200, defaultReps)));
  const [timeSec, setTimeSec] = useState(60);

  const shareUrl = buildChallengeShareUrl({
    creator: profile.username || profile.full_name.split(' ')[0],
    reps,
    timeSec,
    createdAt: Date.now()
  });

  const shareText = `Pushup Legends: ${reps} push-up (${timeSec}s)! ${t('viral.challengeShareCopy')}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      toast(t('viral.challengeCopied'), 'success');
    } catch {
      toast(shareUrl, 'success');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#111318] border border-white/15 p-5 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-5 h-5 text-[#38BDF8] shrink-0" />
            <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
              {t('viral.linkChallengeTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="w-9 h-9 rounded-lg border border-white/10 text-[#9398A6] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs sm:text-sm text-[#9CA3AF] leading-relaxed">
          {t('viral.challengeModalDesc')}
        </p>

        {/* Target Push-ups */}
        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase text-[#9398A6]">{t('viral.challengeReps')}</div>
          <div className="grid grid-cols-4 gap-2">
            {[15, 25, 35, 50].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setReps(val)}
                className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer transition-colors ${
                  reps === val
                    ? 'bg-[#FF5C1A] border-[#FF5C1A] text-[#09090B]'
                    : 'bg-[#0D0E12] border-white/10 text-[#E5E7EB]'
                }`}
              >
                {val}
              </button>
            ))}
          </div>
        </div>

        {/* Time Limit */}
        <div className="space-y-2">
          <div className="text-[11px] font-mono uppercase text-[#9398A6]">{t('battles.time')}</div>
          <div className="grid grid-cols-3 gap-2">
            {[45, 60, 90].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setTimeSec(val)}
                className={`min-h-[44px] rounded-xl border font-mono text-sm font-bold cursor-pointer transition-colors ${
                  timeSec === val
                    ? 'bg-[#38BDF8] border-[#38BDF8] text-[#09090B]'
                    : 'bg-[#0D0E12] border-white/10 text-[#E5E7EB]'
                }`}
              >
                {val}s
              </button>
            ))}
          </div>
        </div>

        {/* Link Preview */}
        <div className="rounded-xl bg-[#0B0D14] border border-white/10 p-3 flex items-center gap-2">
          <span className="font-mono text-[11px] text-[#7DD3FC] truncate flex-1">{shareUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="w-9 h-9 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#F5F2EB] shrink-0 cursor-pointer"
            aria-label="Copy link"
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <a
            href={telegramShareUrl(shareUrl, shareText)}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#09090B] text-xs font-extrabold uppercase tracking-wider transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Telegram
          </a>
          {onStartSelf ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartSelf(reps, timeSec);
              }}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              <Swords className="w-4 h-4" />
              {t('viral.challengeTryNow')}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              {t('viral.copyLink')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
