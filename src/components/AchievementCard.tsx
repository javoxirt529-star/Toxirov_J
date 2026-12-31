import { useEffect, useRef } from 'react';
import { Download, Share2 } from 'lucide-react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import { getLevelInfo, getRank } from '../levels';
import { useToast } from './Toast';

interface Props {
  profile: Profile;
  wallet: Wallet | null;
}

const W = 1080;
const H = 1920;

export function AchievementCard({ profile, wallet }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const toast = useToast();
  const info = getLevelInfo(profile.xp);
  const rank = getRank(info.level);

  function draw(): HTMLCanvasElement | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#09090B';
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, 420, 40, W * 0.5, 420, 760);
    glow.addColorStop(0, 'rgba(255,92,26,0.22)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 3;
    ctx.strokeRect(56, 56, W - 112, H - 112);

    ctx.fillStyle = '#FF5C1A';
    ctx.font = '700 32px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PUSHUP LEGENDS', W / 2, 190);

    ctx.fillStyle = '#F5F2EB';
    ctx.font = '800 84px "Barlow Condensed", sans-serif';
    ctx.fillText(profile.full_name.toUpperCase(), W / 2, 540);

    ctx.fillStyle = '#FF8047';
    ctx.font = '600 38px "JetBrains Mono", monospace';
    ctx.fillText(`@${profile.username}`, W / 2, 610);

    ctx.fillStyle = '#EAB308';
    ctx.font = '700 44px "Barlow Condensed", sans-serif';
    ctx.fillText(`${rank.tier} · ${rank.title.toUpperCase()}`, W / 2, 700);

    // Avatar monogram
    ctx.fillStyle = '#171A22';
    ctx.strokeStyle = '#FF5C1A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(W / 2, 340, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F5F2EB';
    ctx.font = '800 92px "Barlow Condensed", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(profile.full_name.charAt(0).toUpperCase(), W / 2, 346);
    ctx.textBaseline = 'alphabetic';

    const stats: [string, string][] = [
      ['DARAJA', String(info.level)],
      ['XP', profile.xp.toLocaleString()],
      ['PUSH-UP', profile.pushups.toLocaleString()],
      ['YADRO', (wallet?.balance ?? 0).toLocaleString()],
      ['YENGILGAN BOSS', String(profile.completed.length)],
      ['ENG YAXSHI SERIYA', `${profile.best_streak} KUN`]
    ];

    stats.forEach(([k, v], i) => {
      const y = 890 + i * 135;
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(120, y + 36);
      ctx.lineTo(W - 120, y + 36);
      ctx.stroke();

      ctx.fillStyle = '#9398A6';
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(k, 120, y);

      ctx.fillStyle = '#F5F2EB';
      ctx.font = '700 52px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(v, W - 120, y + 4);
    });

    ctx.fillStyle = '#9398A6';
    ctx.font = '500 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('toxirov-j.netlify.app', W / 2, H - 110);
    return canvas;
  }

  useEffect(() => {
    draw();
  });

  function download() {
    const canvas = draw();
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pushup-legends-${profile.username}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Natija kartochkasi yuklab olindi', 'success');
    }, 'image/png');
  }

  async function share() {
    const canvas = draw();
    if (!canvas) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const file = new File([blob], `pushup-legends-${profile.username}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: 'Pushup Legends', text: 'Mening arena natijalarim!' });
        } catch {
          // user cancelled
        }
      } else {
        download();
      }
    }, 'image/png');
  }

  return (
    <div className="bg-[#111318] border border-white/[0.08] rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:gap-6 items-center sm:items-start text-center sm:text-left">
      <canvas
        ref={canvasRef}
        className="w-[120px] h-[213px] max-w-full rounded-lg border border-white/10 shrink-0"
        aria-label="Yutuq kartochkasi"
      />
      <div className="flex-1 min-w-0 w-full">
        <h3 className="font-display text-2xl font-bold uppercase text-[#F5F2EB] mb-1">Natija kartochkasi</h3>
        <p className="text-sm text-[#9398A6] mb-4 sm:mb-5">
          Telegram yoki Instagram Story uchun 1080×1920 formatdagi shaxsiy jangchi kartochkangiz.
        </p>
        <div className="flex flex-wrap justify-center sm:justify-start gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={share}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-sm font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Ulashish
          </button>
          <button
            type="button"
            onClick={download}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-white/12 text-[#F5F2EB] hover:bg-white/[0.04] text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Yuklab olish
          </button>
        </div>
      </div>
    </div>
  );
}
