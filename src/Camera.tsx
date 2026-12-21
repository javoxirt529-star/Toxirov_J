import { useEffect, useRef, useState } from 'react';
import type { PoseLandmarker as PLType, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { RefreshCw, Volume2, VolumeX, Camera as CameraIcon, CameraOff, Zap } from 'lucide-react';
import { fetchEquippedSkin, DEFAULT_SKIN, type SkinConfig } from './lib/shop';
import { playRep } from './lib/sound';
import { getSoundEnabled, setSoundEnabled, getVibrationEnabled } from './lib/settings';
import {
  LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA,
  drawSkeleton, createRenderState, emitRepBurst, detectPerf,
  type RenderState, type PerfLevel, type Landmark
} from './lib/skinRender';

const MIN_VIS = 0.3;
const DOWN_ANGLE = 100;
const UP_ANGLE = 150;
const STRAIGHT_ANGLE = 148;
const MAX_BODY_TILT = 38;
const MIN_SHOULDER_DROP = 0.035;
const MIN_REP_MS = 550;
const FRAME_GAP_MS = 66;
const SMOOTH_FRAMES = 4;

const MODEL_CDN_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const WASM_CDN_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';

interface CameraProps {
  onPushup?: () => void;
}

const SIM_POSE_UP: Landmark[] = [
  { x: 0.5, y: 0.28, visibility: 1 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0.39, y: 0.43, visibility: 1 },
  { x: 0.61, y: 0.43, visibility: 1 },
  { x: 0.32, y: 0.57, visibility: 1 },
  { x: 0.68, y: 0.57, visibility: 1 },
  { x: 0.34, y: 0.72, visibility: 1 },
  { x: 0.66, y: 0.72, visibility: 1 },
  { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 },
  { x: 0.43, y: 0.68, visibility: 1 },
  { x: 0.57, y: 0.68, visibility: 1 },
  { x: 0.44, y: 0.80, visibility: 1 },
  { x: 0.56, y: 0.80, visibility: 1 },
  { x: 0.45, y: 0.90, visibility: 1 },
  { x: 0.55, y: 0.90, visibility: 1 }
];

export function Camera({ onPushup }: CameraProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PLType | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastDetectRef = useRef<number>(0);

  const phaseRef = useRef<'up' | 'down'>('up');
  const upShoulderYRef = useRef<number | null>(null);
  const lastRepRef = useRef<number>(0);
  const angleBufRef = useRef<number[]>([]);
  const skinConfigRef = useRef<SkinConfig>(DEFAULT_SKIN);
  const renderStateRef = useRef<RenderState>(createRenderState());
  const perfRef = useRef<PerfLevel>(detectPerf());
  const dipRef = useRef<number>(0);

  const onPushupRef = useRef(onPushup);
  useEffect(() => {
    onPushupRef.current = onPushup;
  }, [onPushup]);

  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [cameraEnabled, setCameraEnabled] = useState<boolean>(true);
  const [modelReady, setModelReady] = useState<boolean>(false);
  const [modelLoading, setModelLoading] = useState<boolean>(false);
  const [status, setStatus] = useState<string>('Kamera tayyorlanmoqda...');
  const [error, setError] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [repCount, setRepCount] = useState<number>(0);
  const [liveAngle, setLiveAngle] = useState<number | null>(null);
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

  // Init real MediaPipe PoseLandmarker (works in both Demo and Production!)
  useEffect(() => {
    if (!cameraEnabled) return;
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

        // Try local full model only if it exists and is not Vite's SPA HTML fallback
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

        let lm;
        try {
          lm = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numPoses: 1
          });
        } catch {
          if (modelPath !== MODEL_CDN_URL) {
            lm = await PoseLandmarker.createFromOptions(vision, {
              baseOptions: { modelAssetPath: MODEL_CDN_URL, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numPoses: 1
            });
          } else {
            const cdnVision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);
            lm = await PoseLandmarker.createFromOptions(cdnVision, {
              baseOptions: { modelAssetPath: MODEL_CDN_URL, delegate: 'CPU' },
              runningMode: 'VIDEO',
              numPoses: 1
            });
          }
        }
        if (cancelled) {
          lm.close();
          return;
        }
        landmarkerRef.current = lm;
        setModelReady(true);
        setStatus((prev) => (prev.includes('tayyorlanmoqda') ? 'Push-up holatiga tushing' : prev));
      } catch {
        if (!cancelled) {
          setModelReady(false);
          setError((prev) => prev || 'AI model yuklanmadi — simulyator faol');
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
  }, [cameraEnabled]);

  // Real camera stream (works in both Demo and Production!)
  useEffect(() => {
    if (!cameraEnabled) {
      setCameraActive(false);
      setError('');
      setLiveAngle(null);
      setStatus('Kamera o‘chiq — tugma yoki Space');
      return;
    }

    let active = true;
    async function startCamera() {
      setError('');
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Kamera mavjud emas — simulyator faol');
        setCameraActive(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facingRef.current, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraActive(true);
          setStatus(landmarkerRef.current ? 'Push-up holatiga tushing' : 'AI model yuklanmoqda...');
        }
      } catch (e) {
        const err = e as DOMException;
        if (err.name === 'NotAllowedError') {
          setError('Kamera ruxsati berilmadi — sozlamadan yoqing');
        } else if (err.name === 'NotFoundError') {
          setError('Kamera topilmadi — simulyator faol');
        } else {
          setError('Kamera ulanmadi — simulyator faol');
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
  }, [facing, cameraEnabled]);

  // Detection & Skeleton Render loop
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

      if (cameraActive && video && video.readyState >= 2) {
        if (lm) {
          if (now - lastDetectRef.current < FRAME_GAP_MS) return;
          lastDetectRef.current = now;
          try {
            const result = lm.detectForVideo(video, now);
            const pose = result?.landmarks?.[0];
            const w = video.videoWidth || 640;
            const h = video.videoHeight || 480;
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            drawSkeleton(
              ctx,
              w,
              h,
              pose as unknown as Landmark[] | undefined,
              skinConfigRef.current,
              renderStateRef.current,
              now,
              perfRef.current
            );
            if (pose) processPose(pose, now);
          } catch {
            // ignore transient frame error
          }
        } else {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      } else {
        // Equipped-skin mannequin preview when camera is off / unavailable
        const w = 480;
        const h = 360;
        if (canvas.width !== w) canvas.width = w;
        if (canvas.height !== h) canvas.height = h;
        dipRef.current = Math.max(0, dipRef.current - 0.055);
        const drop = Math.sin(dipRef.current * Math.PI) * 0.14;
        const breath = Math.sin(now * 0.0025) * 0.012;
        const animated = SIM_POSE_UP.map((p, idx) => {
          if (idx === LS || idx === RS) return { ...p, y: p.y + drop + breath };
          if (idx === LE || idx === RE)
            return { ...p, y: p.y + drop * 0.7, x: idx === LE ? p.x - drop * 0.35 : p.x + drop * 0.35 };
          if (idx === LH || idx === RH) return { ...p, y: p.y + drop * 0.35 };
          return p;
        });
        drawSkeleton(ctx, w, h, animated, skinConfigRef.current, renderStateRef.current, now, perfRef.current);
      }
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [cameraActive]);

  function angleAt(a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark): number {
    const abx = a.x - b.x;
    const aby = a.y - b.y;
    const cbx = c.x - b.x;
    const cby = c.y - b.y;
    const dot = abx * cbx + aby * cby;
    const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
    if (mag < 1e-6) return 0;
    return Math.acos(Math.min(1, Math.max(-1, dot / mag))) * (180 / Math.PI);
  }

  function vis(lm: NormalizedLandmark[] | undefined, idx: number): number {
    return lm?.[idx]?.visibility ?? 0;
  }

  function bodyTilt(shoulder: NormalizedLandmark, hip: NormalizedLandmark): number {
    return Math.atan2(Math.abs(hip.y - shoulder.y), Math.abs(hip.x - shoulder.x)) * (180 / Math.PI);
  }

  function triggerRepFeedback(nx: number, ny: number, w: number) {
    setRepCount((c) => c + 1);
    setStatus('To‘g‘ri! +1');
    playRep();
    emitRepBurst(renderStateRef.current, skinConfigRef.current, nx, ny, w, perfRef.current);
    if (getVibrationEnabled()) {
      try {
        navigator.vibrate?.(50);
      } catch {
        // ignore
      }
    }
    onPushupRef.current?.();
  }

  function processPose(pose: NormalizedLandmark[], now: number) {
    const leftVis = (vis(pose, LS) + vis(pose, LE) + vis(pose, LW)) / 3;
    const rightVis = (vis(pose, RS) + vis(pose, RE) + vis(pose, RW)) / 3;
    if (leftVis < MIN_VIS && rightVis < MIN_VIS) {
      setStatus('Qo‘llar ko‘rinmayapti');
      setLiveAngle(null);
      return;
    }
    const useLeft = leftVis >= rightVis;
    const sh = pose[useLeft ? LS : RS];
    const el = pose[useLeft ? LE : RE];
    const wr = pose[useLeft ? LW : RW];
    if (!sh || !el || !wr || (sh.visibility ?? 0) < MIN_VIS || (el.visibility ?? 0) < MIN_VIS) {
      setStatus('Qo‘llar aniq ko‘rinmayapti');
      return;
    }
    const hipL = pose[LH];
    const hipR = pose[RH];
    const hip = (hipL?.visibility ?? 0) >= (hipR?.visibility ?? 0) ? hipL : hipR;
    if (!hip || (hip.visibility ?? 0) < MIN_VIS) {
      setStatus('Bel va tana to‘liq ko‘rinsin');
      return;
    }
    const ankle = pose[useLeft ? LA : RA];
    const knee = pose[useLeft ? LK : RK];

    const raw = angleAt(sh, el, wr);
    const buf = angleBufRef.current;
    buf.push(raw);
    if (buf.length > SMOOTH_FRAMES) buf.shift();
    const angle = buf.reduce((s, v) => s + v, 0) / buf.length;
    setLiveAngle(Math.round(angle));

    if (bodyTilt(sh, hip) >= MAX_BODY_TILT) {
      phaseRef.current = 'up';
      upShoulderYRef.current = null;
      angleBufRef.current = [];
      setStatus('Push-up holatiga tushing');
      return;
    }

    let straight = true;
    if (ankle && knee && (ankle.visibility ?? 0) >= MIN_VIS) {
      if (angleAt(sh, hip, ankle) < STRAIGHT_ANGLE) straight = false;
    }

    const shoulderY = sh.y;
    if (phaseRef.current === 'up' && angle < DOWN_ANGLE) {
      if (upShoulderYRef.current === null) upShoulderYRef.current = shoulderY;
      if (shoulderY - (upShoulderYRef.current ?? shoulderY) >= MIN_SHOULDER_DROP) {
        phaseRef.current = 'down';
        setStatus('Yuqoriga ko‘tariling!');
      } else {
        setStatus('Yana biroz pastga tushing');
      }
      return;
    }

    if (phaseRef.current === 'down' && angle > UP_ANGLE) {
      if (!straight) {
        setStatus('Tana to‘g‘ri bo‘lsin');
        return;
      }
      if (now - lastRepRef.current < MIN_REP_MS) {
        setStatus('Biroz sekinroq');
        phaseRef.current = 'up';
        upShoulderYRef.current = shoulderY;
        return;
      }
      phaseRef.current = 'up';
      upShoulderYRef.current = shoulderY;
      lastRepRef.current = now;
      triggerRepFeedback(sh.x, sh.y, videoRef.current?.videoWidth || 640);
    }
  }

  function simulateRep() {
    dipRef.current = 1;
    triggerRepFeedback(0.5, 0.42, 480);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        (e.target as HTMLElement | null)?.tagName !== 'BUTTON' &&
        (e.target as HTMLElement | null)?.tagName !== 'INPUT'
      ) {
        e.preventDefault();
        simulateRep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function toggleSound() {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      return next;
    });
  }

  const mirror = cameraActive && facing === 'user';

  return (
    <div className="flex flex-col w-full">
      <div className="relative aspect-[4/3] w-full bg-[#09090B] surface-grid overflow-hidden rounded-t-xl">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`w-full h-full object-cover transition-opacity ${cameraActive ? 'opacity-100' : 'opacity-0'} ${mirror ? 'scale-x-[-1]' : ''}`}
        />
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full object-contain pointer-events-none ${mirror ? 'scale-x-[-1]' : ''}`}
          data-testid="arena-skeleton-canvas"
        />

        {/* Corner framing brackets */}
        <div className="pointer-events-none absolute inset-4">
          <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-white/25" />
          <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-white/25" />
          <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-white/25" />
          <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-white/25" />
        </div>

        {/* Status Bar */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
          <div
            className={`px-3 py-1.5 rounded-md bg-[#09090B]/85 border border-white/10 text-xs font-medium flex items-center gap-2 max-w-[68%] ${
              error ? 'text-[#FCA5A5]' : 'text-[#F5F2EB]'
            }`}
          >
            {cameraActive ? (
              <CameraIcon className="w-3.5 h-3.5 text-[#22C55E] shrink-0" />
            ) : (
              <CameraOff className="w-3.5 h-3.5 text-[#FF5C1A] shrink-0" />
            )}
            <span className="truncate">{error || status}</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {cameraActive && (
              <button
                type="button"
                onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#09090B]/85 border border-white/10 text-xs font-medium text-[#F5F2EB] hover:border-[#FF5C1A]/50 transition-colors"
                title="Kamerani almashtirish"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {facing === 'user' ? 'Orqa' : 'Old'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setCameraEnabled((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#09090B]/85 border border-white/10 text-xs font-medium text-[#F5F2EB] hover:border-[#FF5C1A]/50 transition-colors"
            >
              {cameraEnabled ? 'O‘chirish' : 'Kamera'}
            </button>
          </div>
        </div>

        {/* Live AI Angle Telemetry */}
        {cameraActive && (
          <div className="absolute bottom-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#09090B]/85 border border-white/10 font-mono text-[11px] tabular-nums">
            <span className={modelReady ? 'text-[#4ADE80]' : 'text-[#FACC15]'}>
              {modelReady ? 'AI FAOL' : modelLoading ? 'YUKLANMOQDA' : 'KUTILMOQDA'}
            </span>
            {liveAngle !== null && (
              <>
                <span className="text-white/20">·</span>
                <span className="text-[#F5F2EB] font-bold">{liveAngle}°</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Control Strip */}
      <div className="px-4 py-3.5 bg-[#14161D] border-t border-white/[0.08] rounded-b-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="font-mono text-2xl font-bold text-[#F5F2EB] tabular-nums animate-rep-pop" key={repCount}>
            {repCount}
          </div>
          <span className="text-xs text-[#9398A6]">rep</span>
        </div>

        <div className="flex items-center gap-2">
          {!cameraActive && (
            <button
              type="button"
              data-testid="sim-rep-btn"
              onClick={simulateRep}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FF5C1A] hover:bg-[#FF7036] text-[#09090B] text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" />
              +1 Push-up
            </button>
          )}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Ovozni o‘chirish' : 'Ovozni yoqish'}
            className="p-2 rounded-lg border border-white/10 text-[#9398A6] hover:text-[#F5F2EB] hover:bg-white/[0.04] transition-colors"
          >
            {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
