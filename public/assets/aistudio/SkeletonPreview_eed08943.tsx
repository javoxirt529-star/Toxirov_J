import { useEffect, useRef } from 'react';
import type { SkinConfig } from '../lib/shop';
import { drawSkeleton, createRenderState, detectPerf, type Landmark } from '../lib/skinRender';

interface Props {
  config: SkinConfig;
  size?: number;
  large?: boolean;
}

// Demo pose (normalized 0..1)
const POSE: Landmark[] = [
  { x: 0.5, y: 0.18, visibility: 1 },   // 0 head (not used)
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, // 0-10
  { x: 0.35, y: 0.34, visibility: 1 }, // 11 LS
  { x: 0.65, y: 0.34, visibility: 1 }, // 12 RS
  { x: 0.28, y: 0.5, visibility: 1 },  // 13 LE
  { x: 0.72, y: 0.5, visibility: 1 },  // 14 RE
  { x: 0.3, y: 0.66, visibility: 1 },  // 15 LW
  { x: 0.7, y: 0.66, visibility: 1 },  // 16 RW
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, // 17-22
  { x: 0.4, y: 0.66, visibility: 1 },  // 23 LH
  { x: 0.6, y: 0.66, visibility: 1 },  // 24 RH
  { x: 0.42, y: 0.82, visibility: 1 }, // 25 LK
  { x: 0.58, y: 0.82, visibility: 1 }, // 26 RK
  { x: 0.44, y: 0.96, visibility: 1 }, // 27 LA
  { x: 0.56, y: 0.96, visibility: 1 }  // 28 RA
];

export function SkeletonPreview({ config, size = 120, large = false }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cfgRef = useRef(config);
  cfgRef.current = config;
  const stateRef = useRef(createRenderState());
  const perfRef = useRef(detectPerf());

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderSize = large ? 240 : size;
    canvas.width = renderSize * dpr;
    canvas.height = renderSize * dpr;
    ctx.scale(dpr, dpr);
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = performance.now();
      drawSkeleton(ctx, renderSize, renderSize, POSE, cfgRef.current, stateRef.current, t, perfRef.current);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [size, large]);

  const displaySize = large ? 240 : size;
  return <canvas ref={canvasRef} style={{ width: displaySize, height: displaySize }} />;
}
