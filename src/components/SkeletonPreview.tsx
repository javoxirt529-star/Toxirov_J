import { useEffect, useRef } from 'react';
import type { SkinConfig } from '../lib/shop';
import { drawSkeleton, createRenderState, detectPerf, type Landmark } from '../lib/skinRender';

interface Props {
  config: SkinConfig;
  size?: number;
  large?: boolean;
}

const POSE: Landmark[] = [
  { x: 0.5, y: 0.16, visibility: 1 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0.34, y: 0.34, visibility: 1 },
  { x: 0.66, y: 0.34, visibility: 1 },
  { x: 0.25, y: 0.5, visibility: 1 },
  { x: 0.75, y: 0.5, visibility: 1 },
  { x: 0.28, y: 0.66, visibility: 1 },
  { x: 0.72, y: 0.66, visibility: 1 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0.39, y: 0.66, visibility: 1 },
  { x: 0.61, y: 0.66, visibility: 1 },
  { x: 0.41, y: 0.82, visibility: 1 },
  { x: 0.59, y: 0.82, visibility: 1 },
  { x: 0.43, y: 0.95, visibility: 1 },
  { x: 0.57, y: 0.95, visibility: 1 }
];

export function SkeletonPreview({ config, size = 132, large = false }: Props) {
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let raf = 0;

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const t = performance.now();
      // Subtle breathing motion on the preview mannequin
      const sway = Math.sin(t * 0.0028) * 0.014;
      const animated = POSE.map((p, idx) =>
        idx === 13 || idx === 14 || idx === 15 || idx === 16 ? { ...p, y: p.y + sway } : p
      );
      drawSkeleton(ctx, renderSize, renderSize, animated, cfgRef.current, stateRef.current, t, perfRef.current);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [size, large]);

  const displaySize = large ? 240 : size;
  return (
    <canvas
      ref={canvasRef}
      style={{ width: displaySize, height: displaySize }}
      className="max-w-full h-auto aspect-square"
      aria-label="Skin preview"
    />
  );
}
