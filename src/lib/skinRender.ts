export const LS = 11;
export const RS = 12;
export const LE = 13;
export const RE = 14;
export const LW = 15;
export const RW = 16;
export const LH = 23;
export const RH = 24;
export const LK = 25;
export const RK = 26;
export const LA = 27;
export const RA = 28;

export interface Landmark {
  x: number;
  y: number;
  visibility?: number;
}

export interface SkinParticleConfig {
  type: 'fire' | 'snow' | 'star' | 'spark';
  count: number;
  color: string;
}

export interface SkinTrailConfig {
  length: number;
  color: string;
}

export interface SkinConfig {
  stroke: string;
  strokeWidth: number;
  glow: number;
  glowColor: string;
  jointColor: string;
  jointRadius: number;
  animation?: 'pulse' | 'wave' | 'rainbow' | 'glitch' | 'none';
  jointShape?: 'circle' | 'diamond' | 'star' | 'ring';
  gradient?: string[];
  particles?: SkinParticleConfig;
  trail?: SkinTrailConfig;
  repBurst?: { color: string; count: number };
}

export interface PerfLevel {
  maxParticles: number;
  glowScale: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  type: 'fire' | 'snow' | 'star' | 'spark';
}

export interface RenderState {
  particles: Particle[];
  trail: { x: number; y: number }[][];
  burstFlash: number;
}

const BONES: [number, number][] = [
  [LS, RS],
  [LS, LE],
  [LE, LW],
  [RS, RE],
  [RE, RW],
  [LS, LH],
  [RS, RH],
  [LH, RH],
  [LH, LK],
  [LK, LA],
  [RH, RK],
  [RK, RA]
];

const JOINTS = [LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA];

export function detectPerf(): PerfLevel {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  return cores <= 2
    ? { maxParticles: 16, glowScale: 0.65 }
    : { maxParticles: 40, glowScale: 1 };
}

export function createRenderState(): RenderState {
  return { particles: [], trail: [], burstFlash: 0 };
}

export function emitRepBurst(
  state: RenderState,
  config: SkinConfig,
  nx: number,
  ny: number,
  width: number,
  perf: PerfLevel
): void {
  const count = Math.min(config.repBurst?.count ?? 14, perf.maxParticles);
  const color = config.repBurst?.color ?? config.stroke ?? '#FF5C1A';
  const height = width * 0.75;
  const cx = nx * width;
  const cy = ny * height;
  state.burstFlash = 1;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 1.6 + Math.random() * 3.8;
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 0,
      maxLife: 24 + Math.random() * 18,
      size: 2.2 + Math.random() * 2.8,
      color,
      type: config.particles?.type ?? 'spark'
    });
  }
  if (state.particles.length > perf.maxParticles * 2) {
    state.particles.splice(0, state.particles.length - perf.maxParticles * 2);
  }
}

function drawJoint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  shape: SkinConfig['jointShape']
) {
  ctx.beginPath();
  if (shape === 'diamond') {
    ctx.moveTo(x, y - r * 1.25);
    ctx.lineTo(x + r * 1.25, y);
    ctx.lineTo(x, y + r * 1.25);
    ctx.lineTo(x - r * 1.25, y);
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * i) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 1.45 : r * 0.6;
      const px = x + Math.cos(ang) * rad;
      const py = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (shape === 'ring') {
    ctx.arc(x, y, r * 1.15, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pose: Landmark[] | undefined,
  cfg: SkinConfig,
  state: RenderState,
  now: number,
  perf: PerfLevel
): void {
  ctx.clearRect(0, 0, w, h);
  if (!pose) return;

  const t = now * 0.004;
  let strokeColor = cfg.stroke || '#FF5C1A';
  if (cfg.animation === 'rainbow') {
    const hue = (now * 0.09) % 360;
    strokeColor = `hsl(${hue}, 88%, 64%)`;
  }

  const pulse =
    cfg.animation === 'pulse' ? 1 + Math.sin(t * 2) * 0.16 : cfg.animation === 'wave' ? 1 + Math.sin(t * 3) * 0.12 : 1;
  const glitchX = cfg.animation === 'glitch' && Math.sin(now * 0.03) > 0.9 ? (Math.random() - 0.5) * 4 : 0;

  // Ambient particles
  if (cfg.particles && state.particles.length < Math.min(cfg.particles.count, perf.maxParticles)) {
    const anchor = pose[JOINTS[Math.floor(Math.random() * JOINTS.length)]];
    if (anchor && (anchor.visibility ?? 0) > 0.2) {
      state.particles.push({
        x: anchor.x * w,
        y: anchor.y * h,
        vx: (Math.random() - 0.5) * 0.8,
        vy: cfg.particles.type === 'fire' ? -0.9 - Math.random() * 1.2 : cfg.particles.type === 'snow' ? 0.5 + Math.random() * 0.8 : (Math.random() - 0.5) * 0.9,
        life: 0,
        maxLife: 28 + Math.random() * 24,
        size: 1.5 + Math.random() * 2.2,
        color: cfg.particles.color,
        type: cfg.particles.type
      });
    }
  }

  // Update & draw particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.life++;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Trail
  if (cfg.trail && cfg.trail.length > 0) {
    const snapshot = JOINTS.map((i) => ({ x: (pose[i]?.x ?? 0) * w, y: (pose[i]?.y ?? 0) * h }));
    state.trail.push(snapshot);
    if (state.trail.length > Math.min(cfg.trail.length, 6)) state.trail.shift();
    state.trail.forEach((frame, idx) => {
      const a = ((idx + 1) / (state.trail.length + 1)) * 0.25;
      ctx.globalAlpha = a;
      ctx.fillStyle = cfg.trail!.color;
      frame.forEach((pt) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    ctx.globalAlpha = 1;
  }

  // Bones
  ctx.save();
  ctx.translate(glitchX, 0);
  if (cfg.gradient && cfg.gradient.length >= 2) {
    const g = ctx.createLinearGradient(w * 0.25, h * 0.2, w * 0.75, h * 0.95);
    cfg.gradient.forEach((col, i) => g.addColorStop(i / (cfg.gradient!.length - 1), col));
    ctx.strokeStyle = g;
  } else {
    ctx.strokeStyle = strokeColor;
  }

  ctx.lineWidth = (cfg.strokeWidth || 4) * pulse + state.burstFlash * 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowBlur = (cfg.glow || 10) * perf.glowScale + state.burstFlash * 12;
  ctx.shadowColor = cfg.glowColor || strokeColor;

  for (const [a, b] of BONES) {
    const pa = pose[a];
    const pb = pose[b];
    if (!pa || !pb) continue;
    if ((pa.visibility ?? 0) < 0.2 || (pb.visibility ?? 0) < 0.2) continue;
    ctx.beginPath();
    ctx.moveTo(pa.x * w, pa.y * h);
    ctx.lineTo(pb.x * w, pb.y * h);
    ctx.stroke();
  }

  // Subtle head ring
  const ls = pose[LS];
  const rs = pose[RS];
  if (ls && rs && (ls.visibility ?? 0) > 0.2 && (rs.visibility ?? 0) > 0.2) {
    const mx = ((ls.x + rs.x) / 2) * w;
    const my = ((ls.y + rs.y) / 2) * h;
    const span = Math.hypot((rs.x - ls.x) * w, (rs.y - ls.y) * h);
    const headR = Math.max(8, span * 0.23);
    const headCy = Math.max(headR + 8, my - span * 0.50);
    ctx.beginPath();
    ctx.arc(mx, headCy, headR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Joints
  ctx.fillStyle = cfg.jointColor || '#F5F2EB';
  ctx.strokeStyle = cfg.jointColor || '#F5F2EB';
  ctx.lineWidth = 2;
  for (const i of JOINTS) {
    const p = pose[i];
    if (!p || (p.visibility ?? 0) < 0.2) continue;
    drawJoint(ctx, p.x * w, p.y * h, (cfg.jointRadius || 5) * (1 + state.burstFlash * 0.35), cfg.jointShape);
  }
  ctx.restore();

  state.burstFlash = Math.max(0, state.burstFlash - 0.08);
}
