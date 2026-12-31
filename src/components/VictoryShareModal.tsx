import { useEffect, useRef, useState } from 'react';
import { Download, Share2, Star, X } from 'lucide-react';
import QRCode from 'qrcode';
import type { Boss } from '../levels';
import { getRank, getRealm } from '../levels';
import { buildChallengeShareUrl } from '../lib/viralFeatures';
import { useT } from '../i18n';
import { useToast } from './Toast';

interface VictoryShareModalProps {
  boss: Boss;
  playerName: string;
  playerLevel: number;
  stars: 1 | 2 | 3;
  reps: number;
  perfectPct: number;
  timeLeftSec: number;
  maxCombo: number;
  isRevenge: boolean;
  onClose: () => void;
}

export function VictoryShareModal({
  boss,
  playerName,
  playerLevel,
  stars,
  reps,
  perfectPct,
  timeLeftSec,
  maxCombo,
  isRevenge,
  onClose
}: VictoryShareModalProps) {
  const { t } = useT();
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);

  const realm = getRealm(boss.realmId);
  const rank = getRank(playerLevel);

  const challengeUrl = buildChallengeShareUrl({
    creator: playerName,
    reps: Math.max(5, reps),
    timeSec: Math.max(20, boss.timeLimit - timeLeftSec),
    bossName: boss.name,
    level: playerLevel,
    createdAt: Date.now()
  });

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    // Background obsidian gradient
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#09090B');
    bg.addColorStop(0.45, '#13151D');
    bg.addColorStop(1, '#09090B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle accent radial glow
    const glow = ctx.createRadialGradient(W / 2, 540, 80, W / 2, 540, 620);
    glow.addColorStop(0, `${realm.accent}38`);
    glow.addColorStop(0.5, `${rank.accent}22`);
    glow.addColorStop(1, 'rgba(9,9,11,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Frame border
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, W - 96, H - 96);

    // Inner corner accents
    ctx.strokeStyle = '#FF5C1A';
    ctx.lineWidth = 8;
    const corner = 56;
    ctx.beginPath();
    ctx.moveTo(48, 48 + corner);
    ctx.lineTo(48, 48);
    ctx.lineTo(48 + corner, 48);
    ctx.moveTo(W - 48 - corner, 48);
    ctx.lineTo(W - 48, 48);
    ctx.lineTo(W - 48, 48 + corner);
    ctx.moveTo(48, H - 48 - corner);
    ctx.lineTo(48, H - 48);
    ctx.lineTo(48 + corner, H - 48);
    ctx.moveTo(W - 48 - corner, H - 48);
    ctx.lineTo(W - 48, H - 48);
    ctx.lineTo(W - 48, H - 48 - corner);
    ctx.stroke();

    // Brand header
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FF5C1A';
    ctx.font = 'bold 34px "JetBrains Mono", monospace';
    ctx.fillText('PUSHUP LEGENDS', W / 2, 160);

    ctx.fillStyle = '#9398A6';
    ctx.font = '600 26px "JetBrains Mono", monospace';
    ctx.fillText(
      `${realm.name.toUpperCase()} · ${boss.stage}/10${isRevenge ? ` · ${t('yarador.revengeMode')}` : ''}`,
      W / 2,
      212
    );

    // Viral Hook Headline
    ctx.fillStyle = '#F5F2EB';
    ctx.font = '900 100px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText(t('yarador.shareTitle').toUpperCase(), W / 2, 360);

    // Prominent Rank Shield Callout
    ctx.fillStyle = `${rank.accent}22`;
    roundRect(ctx, W / 2 - 280, 405, 560, 74, 37);
    ctx.fill();
    ctx.strokeStyle = rank.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#F5F2EB';
    ctx.font = 'bold 34px "JetBrains Mono", monospace';
    ctx.fillText(`${rank.tier} · ${rank.title.toUpperCase()} · LVL ${playerLevel}`, W / 2, 454);

    // Stars row
    const starY = 590;
    const starGap = 150;
    for (let i = 0; i < 3; i++) {
      const filled = i < stars;
      const sx = W / 2 + (i - 1) * starGap;
      drawStar(ctx, sx, starY, 5, 56, 25, filled ? '#FDE047' : '#262934', filled ? '#EAB308' : '#3F4454');
    }

    // Boss Name card
    ctx.fillStyle = 'rgba(20,22,29,0.92)';
    roundRect(ctx, 110, 700, W - 220, 200, 28);
    ctx.fill();
    ctx.strokeStyle = `${realm.accent}70`;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = realm.accent;
    ctx.font = 'bold 26px "JetBrains Mono", monospace';
    ctx.fillText(boss.title.toUpperCase(), W / 2, 768);

    ctx.fillStyle = '#F5F2EB';
    ctx.font = '900 82px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.fillText(boss.name.toUpperCase(), W / 2, 855);

    // 2x2 Stats Grid
    const stats = [
      { label: 'REP', value: `${reps}`, color: '#F5F2EB' },
      { label: t('yarador.cleanRatio').toUpperCase(), value: `${perfectPct}%`, color: '#4ADE80' },
      { label: t('yarador.timeLeft').toUpperCase(), value: `${timeLeftSec}s`, color: '#38BDF8' },
      { label: t('yarador.combo').toUpperCase(), value: `${maxCombo}x`, color: '#FDE047' }
    ];

    const boxW = 400;
    const boxH = 175;
    const gap = 36;
    const startX = (W - (boxW * 2 + gap)) / 2;
    const startY = 955;

    stats.forEach((s, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = startX + col * (boxW + gap);
      const y = startY + row * (boxH + gap);

      ctx.fillStyle = 'rgba(17,19,24,0.96)';
      roundRect(ctx, x, y, boxW, boxH, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#9398A6';
      ctx.font = '600 24px "JetBrains Mono", monospace';
      ctx.fillText(s.label, x + boxW / 2, y + 60);

      ctx.fillStyle = s.color;
      ctx.font = '900 72px "JetBrains Mono", monospace';
      ctx.fillText(s.value, x + boxW / 2, y + 138);
    });

    // Player signature + CTA
    ctx.fillStyle = '#F5F2EB';
    ctx.font = '700 42px "Inter", sans-serif';
    ctx.fillText(playerName, W / 2, 1435);

    ctx.fillStyle = '#FF8047';
    ctx.font = '600 28px "Inter", sans-serif';
    ctx.fillText(t('viral.qrScanHook'), W / 2, 1485);

    // Draw real scannable QR code on the bottom card
    QRCode.toDataURL(challengeUrl, {
      margin: 1,
      width: 240,
      color: { dark: '#09090B', light: '#F5F2EB' }
    })
      .then((dataUrl) => {
        if (cancelled) return;
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          ctx.fillStyle = '#F5F2EB';
          roundRect(ctx, W / 2 - 125, 1525, 250, 250, 24);
          ctx.fill();
          ctx.drawImage(img, W / 2 - 110, 1540, 220, 220);
        };
        img.src = dataUrl;
      })
      .catch(() => {});

    // Footer domain bar
    ctx.fillStyle = '#9398A6';
    ctx.font = 'bold 28px "JetBrains Mono", monospace';
    ctx.fillText('toxirov-j.netlify.app', W / 2, 1835);

    return () => {
      cancelled = true;
    };
  }, [boss, challengeUrl, isRevenge, maxCombo, perfectPct, playerLevel, playerName, rank.accent, rank.tier, rank.title, realm.accent, realm.name, reps, stars, t, timeLeftSec]);

  async function toPngBlob(): Promise<Blob | null> {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  }

  function downloadBlob(blob: Blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pushup-legends-boss-${boss.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast(t('yarador.shareDownloaded'), 'success');
  }

  async function handleDownload() {
    setBusy(true);
    try {
      const blob = await toPngBlob();
      if (blob) downloadBlob(blob);
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    setBusy(true);
    try {
      const blob = await toPngBlob();
      if (!blob) return;
      const file = new File([blob], `pushup-legends-boss-${boss.id}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({
          title: 'Pushup Legends',
          text: `${boss.name} — ${t('yarador.shareTitle')} ${'★'.repeat(stars)} https://toxirov-j.netlify.app`,
          files: [file]
        });
      } else {
        downloadBlob(blob);
      }
    } catch {
      // User cancelled share dialog
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#111318] border border-white/15 p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Star className="w-5 h-5 text-[#FDE047] fill-[#FDE047] shrink-0" />
            <h3 className="font-display text-2xl font-extrabold uppercase text-[#F5F2EB] leading-none truncate">
              {t('yarador.shareVictory')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="w-10 h-10 rounded-lg border border-white/10 text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.06] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mx-auto w-full max-w-[260px] aspect-[9/16] rounded-xl overflow-hidden border border-white/10 bg-[#09090B] shadow-2xl">
          <canvas ref={canvasRef} className="w-full h-full block" />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleShare}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            {t('yarador.shareAction')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A1D26] hover:bg-[#242834] border border-white/12 text-[#F5F2EB] text-xs sm:text-sm font-bold uppercase tracking-wider transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-4 h-4 shrink-0" />
            {t('yarador.downloadAction')}
          </button>
        </div>
      </div>
    </div>
  );
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number,
  fill: string,
  stroke: string
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.lineTo(cx, cy - outerRadius);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}
