import { useCallback, useEffect, useRef, useState } from 'react';
import type { PoseLandmarker as PLType, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { RefreshCw, Volume2, VolumeX, Camera as CameraIcon, CameraOff } from 'lucide-react';
import { fetchEquippedSkin, DEFAULT_SKIN, type SkinConfig } from './lib/shop';
import { playRep } from './lib/sound';
import { getSoundEnabled, setSoundEnabled, getVibrationEnabled } from './lib/settings';
import {
  drawSkeleton,
  createRenderState,
  emitRepBurst,
  detectPerf,
  type RenderState,
  type PerfLevel,
  type Landmark
} from './lib/skinRender';
import {
  createPushupState,
  processPushupFrame,
  type PushupState
} from './lib/pushupCounter';
import { playCoachCue, preloadCoachClips } from './lib/coachAudio';
import type { RepQuality } from './lib/yaradorBoss';

const FRAME_GAP_MS = 33;

const MODEL_CDN_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const WASM_CDN_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';

interface CameraProps {
  onPushup?: (quality?: RepQuality) => void;
  /** 'fullscreen' fills parent flex slot with zero footer strip (for 100dvh Battle Arena). */
  variant?: 'fullscreen' | 'card';
  /** Optional compact badge displayed next to rep counter (e.g. clean crit count). */
  perfectCount?: number;
}

export function Camera({ onPushup, variant = 'card', perfectCount = 0 }: CameraProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PLType | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastDetectRef = useRef<number>(0);

  const pushupStateRef = useRef<PushupState>(createPushupState());
  const skinConfigRef = useRef<SkinConfig>(DEFAULT_SKIN);
  const renderStateRef = useRef<RenderState>(createRenderState());
  const perfRef = useRef<PerfLevel>(detectPerf());
  const repFlashTimerRef = useRef<number>(0);

  const onPushupRef = useRef(onPushup);
  useEffect(() => {
    onPushupRef.current = onPushup;
  }, [onPushup]);

  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [retryToken, setRetryToken] = useState<number>(0);
  const [modelReady, setModelReady] = useState<boolean>(false);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [status, setStatus] = useState<string>('Kamera tayyorlanmoqda...');
  const [error, setError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [repCount, setRepCount] = useState<number>(0);
  const [lastPerfect, setLastPerfect] = useState<boolean>(false);
  const [repFlashKey, setRepFlashKey] = useState<number>(0);
  const [liveAngle, setLiveAngle] = useState<number | null>(null);
  const [depthPct, setDepthPct] = useState<number>(0);
  const [livePhase, setLivePhase] = useState<'up' | 'down'>('up');
  const [soundOn, setSoundOn] = useState<boolean>(getSoundEnabled());

  const facingRef = useRef(facing);
  useEffect(() => {
    facingRef.current = facing;
  }, [facing]);

  // Load equipped skeleton skin
  useEffect(() => {
    let active = true;
    fetchEquippedSkin()
      .then((cfg) => {
        if (active && cfg) skinConfigRef.current = cfg;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Init real MediaPipe PoseLandmarker — ALWAYS ON, zero manual cheat fallback
  useEffect(() => {
    let cancelled = false;
    async function initLandmarker() {
      setModelLoading(true);
      try {
        const { PoseLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
        let vision;
        try {
          vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        } catch {
          vision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);
        }
        if (cancelled) return;

        let modelPath = MODEL_CDN_URL;
        try {
          const head = await fetch('/mediapipe/pose_landmarker_full.task', { method: 'HEAD' });
          const ct = head.headers.get('content-type') || '';
          if (head.ok && !ct.includes('text/html') && !ct.includes('application/json')) {
            modelPath = '/mediapipe/pose_landmarker_full.task';
          }
        } catch {
          // use CDN model
        }
        if (cancelled) return;

        const opts = {
          baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' as const },
          runningMode: 'VIDEO' as const,
          numPoses: 1,
          minPoseDetectionConfidence: 0.55,
          minPosePresenceConfidence: 0.55,
          minTrackingConfidence: 0.55
        };

        let lm: PLType;
        try {
          lm = await PoseLandmarker.createFromOptions(vision, opts);
        } catch {
          if (modelPath !== MODEL_CDN_URL) {
            lm = await PoseLandmarker.createFromOptions(vision, {
              ...opts,
              baseOptions: { modelAssetPath: MODEL_CDN_URL, delegate: 'CPU' }
            });
          } else {
            const cdnVision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);
            lm = await PoseLandmarker.createFromOptions(cdnVision, {
              ...opts,
              baseOptions: { modelAssetPath: MODEL_CDN_URL, delegate: 'CPU' }
            });
          }
        }
        if (cancelled) {
          lm.close();
          return;
        }
        landmarkerRef.current = lm;
        setModelReady(true);
        setStatus((prev) => (prev.includes('tayyorlanmoqda') ? 'Butun tanangiz kadrga sig‘sin' : prev));
      } catch {
        if (!cancelled) {
          setModelReady(false);
          setError('AI model yuklanmadi — internetni tekshirib qayta urining');
        }
      } finally {
        if (!cancelled) setModelLoading(false);
      }
    }
    initLandmarker();
    return () => {
      cancelled = true;
      try {
        landmarkerRef.current?.close();
      } catch {
        // ignore
      }
      landmarkerRef.current = null;
      setModelReady(false);
    };
  }, [retryToken]);

  // Real camera stream — always active during combat (no turn-off cheat button!)
  useEffect(() => {
    let active = true;
    async function startCamera() {
      setError('');
      setStatus('Kamera ulanmoqda...');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Qurilmada kamera topilmadi yoki brauzer qo‘llamaydi');
        setCameraActive(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: facingRef.current,
            width: { ideal: 640 },
            height: { ideal: 480 }
          },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const track = stream.getVideoTracks()[0];
        if (track) {
          track.onended = () => {
            if (active) {
              setCameraActive(false);
              setError('Kamera aloqasi uzildi — qayta urining');
            }
          };
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraActive(true);
          preloadCoachClips();
          setStatus(landmarkerRef.current ? 'Butun tanangiz kadrga sig‘sin' : 'AI model yuklanmoqda...');
        }
      } catch (e) {
        const err = e as DOMException;
        if (err.name === 'NotAllowedError') {
          setError('Kamera ruxsati berilmadi — brauzer sozlamasidan ruxsat bering');
        } else if (err.name === 'NotFoundError') {
          setError('Kamera topilmadi — push-up sanash uchun kamera shart');
        } else {
          setError('Kamera ulanmadi — qayta urinish tugmasini bosing');
        }
        setCameraActive(false);
      }
    }
    startCamera();
    return () => {
      active = false;
      setCameraActive(false);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [facing, retryToken]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, Math.round(rect.width)) || 480;
    const ch = Math.max(1, Math.round(rect.height)) || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(cw * dpr);
    const targetH = Math.round(ch * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => resizeCanvas());
    ro.observe(el);
    resizeCanvas();
    return () => ro.disconnect();
  }, [resizeCanvas]);

  const triggerRepFeedback = useCallback((nx: number, ny: number, w: number, quality?: RepQuality) => {
    setRepCount((c) => c + 1);
    setLastPerfect(Boolean(quality?.isPerfect));
    setRepFlashKey((k) => k + 1);
    setStatus(quality?.isPerfect ? 'TOZA! ×2 KRIT!' : 'Zo‘r! +1');
    playRep();
    emitRepBurst(renderStateRef.current, skinConfigRef.current, nx, ny, w, perfRef.current);
    if (getVibrationEnabled()) {
      try {
        navigator.vibrate?.(quality?.isPerfect ? [40, 25, 55] : 50);
      } catch {
        // ignore
      }
    }
    if (repFlashTimerRef.current) window.clearTimeout(repFlashTimerRef.current);
    repFlashTimerRef.current = window.setTimeout(() => setLastPerfect(false), 900);
    onPushupRef.current?.(quality);
  }, []);

  useEffect(() => {
    return () => {
      if (repFlashTimerRef.current) window.clearTimeout(repFlashTimerRef.current);
    };
  }, []);

  // Detection & Skeleton Render loop (REAL camera poses ONLY)
  useEffect(() => {
    const loop = () => {
      rafRef.current = requestAnimationFrame(loop);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const now = performance.now();
      const video = videoRef.current;
      const lm = landmarkerRef.current;

      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(1, Math.round(rect.width)) || 480;
      const ch = Math.max(1, Math.round(rect.height)) || 360;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(cw * dpr);
      const targetH = Math.round(ch * dpr);
      if (canvas.width !== targetW) canvas.width = targetW;
      if (canvas.height !== targetH) canvas.height = targetH;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (cameraActive && video && video.readyState >= 2 && lm) {
        if (now - lastDetectRef.current < FRAME_GAP_MS) return;
        lastDetectRef.current = now;
        try {
          const result = lm.detectForVideo(video, now);
          const pose = result?.landmarks?.[0];
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 480;
          const scale = Math.max(cw / vw, ch / vh);
          const drawW = vw * scale;
          const drawH = vh * scale;
          const offsetX = (cw - drawW) / 2;
          const offsetY = (ch - drawH) / 2;
          const mappedPose = pose
            ? (pose as unknown as Landmark[]).map((p) => ({
                ...p,
                x: (offsetX + p.x * drawW) / cw,
                y: (offsetY + p.y * drawH) / ch
              }))
            : undefined;
          drawSkeleton(
            ctx,
            cw,
            ch,
            mappedPose,
            skinConfigRef.current,
            renderStateRef.current,
            now,
            perfRef.current
          );

          const res = processPushupFrame(pushupStateRef.current, pose as NormalizedLandmark[] | undefined, now);
          setLiveAngle(res.angle);
          setDepthPct(res.depthPct);
          setLivePhase(res.phase);
          setStatus(res.status);
          if (!res.repCounted) {
            if (res.status.includes('Butun tanangiz') || res.status.includes('aniq ko‘rinsin')) {
              playCoachCue('show_body', { cooldownMs: 8500 });
            } else if (res.status.includes('Belni tekis')) {
              playCoachCue('back_straight', { cooldownMs: 7000 });
            } else if (res.status.includes('pastga tushiring')) {
              playCoachCue('deeper', { cooldownMs: 7500 });
            } else if (res.status.includes('to‘liq yuqoriga')) {
              playCoachCue('up', { cooldownMs: 6500 });
            }
          }
          if (res.repCounted && res.anchor) {
            const quality: RepQuality | undefined =
              res.isPerfect !== undefined
                ? {
                    isPerfect: res.isPerfect,
                    minDownDeg: res.minDownDeg ?? 95,
                    maxUpDeg: res.maxUpDeg ?? 155
                  }
                : undefined;
            triggerRepFeedback(res.anchor.x, res.anchor.y, vw, quality);
          }
        } catch {
          // ignore transient frame error
        }
      } else {
        ctx.clearRect(0, 0, cw, ch);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [cameraActive, triggerRepFeedback]);

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      return next;
    });
  }

  const mirror = cameraActive && facing === 'user';
  const isFull = variant === 'fullscreen';

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-[#09090B] ${
        isFull
          ? 'h-full touch-none'
          : 'aspect-[4/3] max-h-[60dvh] sm:max-h-none rounded-xl border border-white/[0.08] touch-pan-y'
      }`}
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
          cameraActive ? 'opacity-100' : 'opacity-0'
        } ${mirror ? 'scale-x-[-1]' : ''}`}
      />
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full pointer-events-none ${mirror ? 'scale-x-[-1]' : ''}`}
        data-testid="arena-skeleton-canvas"
      />

      {/* Subtle Corner Brackets */}
      <div className="pointer-events-none absolute inset-3 sm:inset-4">
        <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white/25" />
        <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white/25" />
        <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-white/25" />
        <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-white/25" />
      </div>

      {/* Top Overlay: Compact AI Coaching Status + Camera Flip + Sound (NO turn-off button!) */}
      <div className="absolute top-2.5 left-2.5 right-2.5 z-10 flex items-center justify-between gap-2">
        <div
          className={`px-2.5 py-1.5 rounded-lg bg-[#09090B]/80 backdrop-blur-sm border border-white/10 text-[11px] sm:text-xs font-medium flex items-center gap-1.5 min-w-0 max-w-[70%] ${
            error ? 'text-[#FCA5A5]' : 'text-[#F5F2EB]'
          }`}
        >
          {cameraActive ? (
            <CameraIcon className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
          ) : (
            <CameraOff className="w-3.5 h-3.5 text-[#FF5C1A] shrink-0" />
          )}
          <span className="truncate leading-tight">{error || status}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {cameraActive && (
            <button
              type="button"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
              className="inline-flex items-center justify-center gap-1 min-h-[38px] min-w-[38px] px-2.5 rounded-lg bg-[#09090B]/80 backdrop-blur-sm border border-white/12 text-xs font-semibold text-[#F5F2EB] hover:border-[#FF5C1A]/50 transition-colors cursor-pointer"
              title="Kamerani almashtirish"
              aria-label="Kamerani almashtirish"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{facing === 'user' ? 'Orqa' : 'Old'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#09090B]/80 backdrop-blur-sm border border-white/12 text-[#F5F2EB] hover:border-[#FF5C1A]/50 transition-colors cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-[#9398A6]" />}
          </button>
        </div>
      </div>

      {/* Camera Required Recovery Overlay (NO manual cheat fallback!) */}
      {!cameraActive && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-5 text-center bg-[#09090B]/92">
          <div className="w-14 h-14 rounded-2xl bg-[#FF5C1A]/15 border border-[#FF5C1A]/40 flex items-center justify-center mb-3">
            <CameraOff className="w-7 h-7 text-[#FF8047]" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-extrabold uppercase text-[#F5F2EB] leading-tight">
            {error ? 'Kamera talab qilinadi' : 'Kamera yoqilmoqda...'}
          </p>
          <p className="text-xs sm:text-sm text-[#9398A6] mt-1.5 max-w-xs leading-relaxed">
            {error || 'Adolatli o‘yin uchun barcha push-uplar faqat jonli AI kamera orqali sanaladi.'}
          </p>
          {error && (
            <button
              type="button"
              onClick={() => setRetryToken((n) => n + 1)}
              className="mt-4 min-h-[46px] px-5 rounded-xl bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-extrabold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Qayta urinish
            </button>
          )}
        </div>
      )}

      {/* Clean Rep Flash Overlay */}
      {repFlashKey > 0 && lastPerfect && (
        <div
          key={`flash-${repFlashKey}`}
          className="pointer-events-none absolute inset-x-0 top-14 z-10 flex justify-center animate-dmg-pop"
        >
          <span className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#FDE047] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
            TOZA! ×2 KRIT
          </span>
        </div>
      )}

      {/* Bottom Floating HUD: Big Floor-Readable Rep Counter + AI Angle & Depth Bar */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 z-10 flex items-end justify-between gap-3">
        <div className="flex items-baseline gap-2 px-3 py-1.5 rounded-xl bg-[#09090B]/78 backdrop-blur-sm border border-white/10">
          <span
            key={repCount}
            className="font-display text-5xl sm:text-7xl font-extrabold text-[#F5F2EB] leading-none tabular-nums animate-rep-pop"
          >
            {repCount}
          </span>
          <div className="flex flex-col leading-tight pb-1">
            <span className="font-mono text-[10px] sm:text-xs font-bold uppercase text-[#9398A6]">rep</span>
            {perfectCount > 0 && (
              <span className="font-mono text-[10px] font-bold text-[#4ADE80] tabular-nums">
                TOZA {perfectCount}
              </span>
            )}
          </div>
        </div>

        {cameraActive && (
          <div className="flex flex-col items-end gap-1 px-2.5 py-1.5 rounded-xl bg-[#09090B]/78 backdrop-blur-sm border border-white/10 font-mono text-[10px] sm:text-[11px] tabular-nums min-w-[118px] sm:min-w-[144px]">
            <div className="flex items-center justify-between w-full gap-2">
              <span className={modelReady ? 'text-[#4ADE80] font-bold' : 'text-[#FACC15] font-bold'}>
                {modelReady ? 'AI FAOL' : modelLoading ? 'YUKLANMOQDA' : 'KUTILMOQDA'}
              </span>
              {liveAngle !== null && (
                <span className="text-[#F5F2EB] font-bold">{liveAngle}°</span>
              )}
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  livePhase === 'down' || depthPct >= 95 ? 'bg-[#22C55E]' : 'bg-[#FF5C1A]'
                }`}
                style={{ width: `${depthPct}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
