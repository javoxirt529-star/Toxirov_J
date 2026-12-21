import { useEffect, useRef } from 'react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import { getLevelInfo, getRank } from '../levels';
import { CurrencyIcon } from './CurrencyIcon';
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

  // draw preview on mount
  useEffect(() => {
    draw();
  }, [profile, wallet]);

  function draw(): HTMLCanvasElement | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1a0f06');
    bg.addColorStop(0.5, '#0f0c0a');
    bg.addColorStop(1, '#171210');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // orange glow circles
    const g1 = ctx.createRadialGradient(W * 0.8, H * 0.1, 0, W * 0.8, H * 0.1, 600);
    g1.addColorStop(0, 'rgba(255,90,31,0.18)');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    // P badge
    const bx = W / 2;
    const by = 240;
    const br = 110;
    const badgeGrad = ctx.createLinearGradient(bx - br, by - br, bx + br, by + br);
    badgeGrad.addColorStop(0, '#ff5a1f');
    badgeGrad.addColorStop(1, '#ff8a2b');
    ctx.fillStyle = badgeGrad;
    ctx.shadowColor = 'rgba(255,138,43,0.6)';
    ctx.shadowBlur = 40;
    ctx.beginPath();
    ctx.roundRect(bx - br, by - br, br * 2, br * 2, 28);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a0f06';
    ctx.font = 'bold 130px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', bx, by + 6);

    // title
    ctx.fillStyle = '#f6ede3';
    ctx.font = 'bold 64px Inter, Arial, sans-serif';
    ctx.fillText('PUSHUP LEGENDS', W / 2, 430);

    // slogan
    ctx.fillStyle = '#a8988a';
    ctx.font = '500 36px Inter, Arial, sans-serif';
    ctx.fillText("O'ZINGNI YENG. AFSONAGA AYLAN.", W / 2, 490);

    // avatar circle (letter)
    const ay = 720;
    const ar = 90;
    const avGrad = ctx.createLinearGradient(W / 2 - ar, ay - ar, W / 2 + ar, ay + ar);
    avGrad.addColorStop(0, '#ff5a1f');
    avGrad.addColorStop(1, '#ff8a2b');
    ctx.fillStyle = avGrad;
    ctx.shadowColor = 'rgba(255,138,43,0.4)';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(W / 2, ay, ar, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a0f06';
    ctx.font = 'bold 80px Inter, Arial, sans-serif';
    ctx.fillText(profile.full_name.charAt(0).toUpperCase(), W / 2, ay + 6);

    // name
    ctx.fillStyle = '#f6ede3';
    ctx.font = 'bold 56px Inter, Arial, sans-serif';
    ctx.fillText(profile.full_name, W / 2, 880);

    // username
    ctx.fillStyle = '#ff8a2b';
    ctx.font = '500 38px Inter, Arial, sans-serif';
    ctx.fillText('@' + profile.username, W / 2, 940);

    // rank
    ctx.font = 'bold 44px Inter, Arial, sans-serif';
    ctx.fillText(rank.icon + ' ' + rank.title, W / 2, 1020);

    // stats grid
    const stats: [string, string][] = [
      ['DARAJA', String(info.level)],
      ['XP', profile.xp.toLocaleString()],
      ['PUSH-UP', profile.pushups.toLocaleString()],
      ['YADRO', String(wallet?.balance ?? 0)],
      ['BOSS', String(profile.completed.length)],
      ['SERIYA', profile.best_streak + ' kun']
    ];
    const startY = 1150;
    const rowH = 110;
    stats.forEach((s, i) => {
      const y = startY + i * rowH;
      ctx.fillStyle = '#a8988a';
      ctx.font = '600 30px Inter, Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(s[0], 140, y);
      ctx.fillStyle = '#ff8a2b';
      ctx.font = 'bold 40px Inter, Arial, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(s[1], W - 140, y);
    });

    // footer line
    ctx.strokeStyle = 'rgba(255,138,43,0.2)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(140, H - 130);
    ctx.lineTo(W - 140, H - 130);
    ctx.stroke();

    ctx.fillStyle = '#6b5d52';
    ctx.font = '500 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('pushup-legends.app', W / 2, H - 80);

    return canvas;
  }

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
      toast('Rasm yuklab olindi!', 'success');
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
          await navigator.share({ files: [file], title: 'PUSHUP LEGENDS', text: 'Mening yutuqlarim!' });
        } catch {
          // ignore
        }
      } else {
        download();
      }
    }, 'image/png');
  }

  return (
    <div className="card mb-18">
      <div className="card-title"><span>🏆</span> Yutuq kartochkasi</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', width: 135, height: 240, borderRadius: 10, overflow: 'hidden', flexShrink: 0 }}>
          <canvas
            ref={canvasRef}
            style={{ width: 135, height: 240 }}
          />
        </div>
        <div className="col" style={{ flex: 1, minWidth: 180 }}>
          <div className="tiny text-dim">Profilingizni ulashing — Telegram/Instagram story uchun 1080x1920 rasm.</div>
          <div className="row wrap mt-12">
            <button className="btn btn-primary btn-sm" onClick={share}>Ulashish</button>
            <button className="btn btn-ghost btn-sm" onClick={download}>Yuklab olish</button>
          </div>
          <div className="row wrap mt-12">
            <span className="badge">{rank.icon} {rank.title}</span>
            <span className="badge badge-muted">⭐ {info.level}-daraja</span>
            <span className="badge badge-muted"><CurrencyIcon size={14} /> {wallet?.balance ?? 0}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
