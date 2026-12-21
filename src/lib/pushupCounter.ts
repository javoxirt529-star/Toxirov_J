export interface PosePoint {
  x: number;
  y: number;
  visibility?: number;
}

export interface PushupConfig {
  minVisibility: number;
  downAngle: number;
  upAngle: number;
  straightAngle: number;
  maxBodyTiltDeg: number;
  minShoulderDrop: number;
  minRepMs: number;
  emaAlpha: number;
  maxAngleJumpDeg: number;
  downDwellFrames: number;
  upDwellFrames: number;
  poseLostResetMs: number;
  maxDownHoldMs: number;
}

export const DEFAULT_PUSHUP_CONFIG: PushupConfig = {
  minVisibility: 0.28,
  downAngle: 102,
  upAngle: 148,
  straightAngle: 138,
  // Allows side-view horizontal plank AND slightly angled laptop/phone webcams
  maxBodyTiltDeg: 58,
  // Relative shoulder drop threshold (small enough for angled cams, strict enough against jitter)
  minShoulderDrop: 0.022,
  minRepMs: 580,
  emaAlpha: 0.42,
  maxAngleJumpDeg: 45,
  downDwellFrames: 2,
  upDwellFrames: 2,
  poseLostResetMs: 1100,
  maxDownHoldMs: 6500
};

export interface PushupState {
  phase: 'up' | 'down';
  smoothedAngle: number | null;
  upShoulderY: number | null;
  downFrames: number;
  upFrames: number;
  downEnteredAt: number | null;
  lastRepAt: number;
  lastSeenAt: number;
  repCount: number;
}

export function createPushupState(): PushupState {
  return {
    phase: 'up',
    smoothedAngle: null,
    upShoulderY: null,
    downFrames: 0,
    upFrames: 0,
    downEnteredAt: null,
    lastRepAt: -10000,
    lastSeenAt: 0,
    repCount: 0
  };
}

export interface PushupStepResult {
  repCounted: boolean;
  angle: number | null;
  /** 0 = top (straight arms), 100 = full bottom depth */
  depthPct: number;
  phase: 'up' | 'down';
  status: string;
  anchor?: { x: number; y: number };
}

// Standard MediaPipe BlazePose landmark indices
const IDX_LS = 11;
const IDX_RS = 12;
const IDX_LE = 13;
const IDX_RE = 14;
const IDX_LW = 15;
const IDX_RW = 16;
const IDX_LH = 23;
const IDX_RH = 24;
const IDX_LA = 27;
const IDX_RA = 28;

export function angleAt(a: PosePoint, b: PosePoint, c: PosePoint): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const dot = abx * cbx + aby * cby;
  const mag = Math.hypot(abx, aby) * Math.hypot(cbx, cby);
  if (mag < 1e-6) return 0;
  return Math.acos(Math.min(1, Math.max(-1, dot / mag))) * (180 / Math.PI);
}

function vis(lm: PosePoint[] | undefined, idx: number): number {
  return lm?.[idx]?.visibility ?? 1;
}

export function bodyTiltDeg(shoulder: PosePoint, hip: PosePoint): number {
  return Math.atan2(Math.abs(hip.y - shoulder.y), Math.abs(hip.x - shoulder.x)) * (180 / Math.PI);
}

function computeDepthPct(angle: number, cfg: PushupConfig): number {
  const span = Math.max(1, cfg.upAngle - cfg.downAngle);
  const pct = ((cfg.upAngle - angle) / span) * 100;
  return Math.round(Math.max(0, Math.min(100, pct)));
}

function resetPoseTracking(state: PushupState) {
  state.phase = 'up';
  state.smoothedAngle = null;
  state.upShoulderY = null;
  state.downFrames = 0;
  state.upFrames = 0;
  state.downEnteredAt = null;
}

/**
 * Pure frame processor for MediaPipe Pushup detection.
 * Features:
 * - Both-arm averaging when visible (reduces single-side occlusion jitter)
 * - EMA angle smoothing with outlier jump clamping
 * - Continuous shoulder Y baseline tracking while at the top ('up' phase)
 * - Multi-frame dwell confirmation to reject noisy single-frame dips/spikes
 * - Tolerant body-tilt & ankle straightness checks (side OR angled webcams)
 */
export function processPushupFrame(
  state: PushupState,
  pose: PosePoint[] | undefined | null,
  nowMs: number,
  cfg: PushupConfig = DEFAULT_PUSHUP_CONFIG
): PushupStepResult {
  if (!pose || pose.length < 25) {
    if (state.lastSeenAt > 0 && nowMs - state.lastSeenAt > cfg.poseLostResetMs) {
      resetPoseTracking(state);
    }
    return {
      repCounted: false,
      angle: state.smoothedAngle !== null ? Math.round(state.smoothedAngle) : null,
      depthPct: 0,
      phase: state.phase,
      status: 'Butun tanangiz kadrga sig‘sin'
    };
  }

  const leftValid =
    vis(pose, IDX_LS) >= cfg.minVisibility &&
    vis(pose, IDX_LE) >= cfg.minVisibility &&
    vis(pose, IDX_LW) >= cfg.minVisibility;
  const rightValid =
    vis(pose, IDX_RS) >= cfg.minVisibility &&
    vis(pose, IDX_RE) >= cfg.minVisibility &&
    vis(pose, IDX_RW) >= cfg.minVisibility;

  if (!leftValid && !rightValid) {
    if (state.lastSeenAt > 0 && nowMs - state.lastSeenAt > cfg.poseLostResetMs) {
      resetPoseTracking(state);
    }
    return {
      repCounted: false,
      angle: state.smoothedAngle !== null ? Math.round(state.smoothedAngle) : null,
      depthPct: 0,
      phase: state.phase,
      status: 'Qo‘llaringiz aniq ko‘rinsin'
    };
  }

  const leftVis = (vis(pose, IDX_LS) + vis(pose, IDX_LE) + vis(pose, IDX_LW)) / 3;
  const rightVis = (vis(pose, IDX_RS) + vis(pose, IDX_RE) + vis(pose, IDX_RW)) / 3;
  const useLeft = leftValid && (!rightValid || leftVis >= rightVis);

  const lAngle = leftValid ? angleAt(pose[IDX_LS], pose[IDX_LE], pose[IDX_LW]) : null;
  const rAngle = rightValid ? angleAt(pose[IDX_RS], pose[IDX_RE], pose[IDX_RW]) : null;

  // When both arms are clearly visible (e.g. front/angled view), blend them for stability
  let rawAngle: number;
  if (lAngle !== null && rAngle !== null && Math.min(leftVis, rightVis) >= 0.45) {
    rawAngle = (lAngle + rAngle) / 2;
  } else {
    rawAngle = useLeft ? (lAngle ?? rAngle ?? 0) : (rAngle ?? lAngle ?? 0);
  }

  const sh = pose[useLeft ? IDX_LS : IDX_RS];
  const shoulderY =
    leftValid && rightValid && Math.min(leftVis, rightVis) >= 0.45
      ? (pose[IDX_LS].y + pose[IDX_RS].y) / 2
      : sh.y;

  const hipL = pose[IDX_LH];
  const hipR = pose[IDX_RH];
  const hip = vis(pose, IDX_LH) >= vis(pose, IDX_RH) ? hipL : hipR;
  const hasHip = Boolean(hip && (hip.visibility ?? 1) >= cfg.minVisibility);

  // Guard against extreme standing/upright frames (with hysteresis so angled cams stay active)
  if (hasHip && bodyTiltDeg(sh, hip) > cfg.maxBodyTiltDeg) {
    state.downFrames = 0;
    state.upFrames = 0;
    state.downEnteredAt = null;
    if (nowMs - state.lastSeenAt > 400) {
      resetPoseTracking(state);
    }
    state.lastSeenAt = nowMs;
    return {
      repCounted: false,
      angle: Math.round(rawAngle),
      depthPct: 0,
      phase: 'up',
      status: 'Push-up holatiga tushing (yon tomondan qarang)'
    };
  }

  state.lastSeenAt = nowMs;

  // Outlier clamp + EMA smoothing
  if (state.smoothedAngle === null) {
    state.smoothedAngle = rawAngle;
  } else {
    const delta = rawAngle - state.smoothedAngle;
    const clamped =
      Math.abs(delta) > cfg.maxAngleJumpDeg
        ? state.smoothedAngle + Math.sign(delta) * cfg.maxAngleJumpDeg
        : rawAngle;
    state.smoothedAngle = state.smoothedAngle + cfg.emaAlpha * (clamped - state.smoothedAngle);
  }

  const angle = state.smoothedAngle;
  const depthPct = computeDepthPct(angle, cfg);

  // Optional body-straightness check ONLY when ankle is strongly visible
  let bodyStraight = true;
  const ankle = pose[useLeft ? IDX_LA : IDX_RA];
  if (hasHip && ankle && (ankle.visibility ?? 0) >= 0.55) {
    if (angleAt(sh, hip, ankle) < cfg.straightAngle) {
      bodyStraight = false;
    }
  }

  // Timeout if player sits at the bottom too long
  if (state.phase === 'down' && state.downEnteredAt !== null && nowMs - state.downEnteredAt > cfg.maxDownHoldMs) {
    state.phase = 'up';
    state.downFrames = 0;
    state.upFrames = 0;
    state.downEnteredAt = null;
    state.upShoulderY = shoulderY;
  }

  if (state.phase === 'up') {
    state.upFrames = 0;

    // Continuously track highest shoulder position (smallest Y) while arms are near top
    if (angle >= cfg.upAngle - 12) {
      if (state.upShoulderY === null) {
        state.upShoulderY = shoulderY;
      } else if (shoulderY < state.upShoulderY) {
        state.upShoulderY = shoulderY;
      } else {
        // Gentle drift downward so standing up / moving mat never traps baseline
        state.upShoulderY = state.upShoulderY + 0.08 * (shoulderY - state.upShoulderY);
      }
    } else if (state.upShoulderY === null) {
      state.upShoulderY = shoulderY;
    }

    if (angle <= cfg.downAngle) {
      const shoulderDrop = shoulderY - (state.upShoulderY ?? shoulderY);
      // Accept drop either via shoulder displacement OR deep elbow bend (<= downAngle - 14)
      const deepEnough = shoulderDrop >= cfg.minShoulderDrop || angle <= cfg.downAngle - 14;
      if (deepEnough) {
        state.downFrames += 1;
        if (state.downFrames >= cfg.downDwellFrames) {
          state.phase = 'down';
          state.downEnteredAt = nowMs;
          state.downFrames = 0;
          return {
            repCounted: false,
            angle: Math.round(angle),
            depthPct,
            phase: 'down',
            status: 'Endi to‘liq yuqoriga ko‘tariling!'
          };
        }
        return {
          repCounted: false,
          angle: Math.round(angle),
          depthPct,
          phase: 'up',
          status: 'Yaxshi, pastda ushlang...'
        };
      }
      state.downFrames = 0;
      return {
        repCounted: false,
        angle: Math.round(angle),
        depthPct,
        phase: 'up',
        status: 'Pastroq tushing!'
      };
    }

    state.downFrames = 0;
    return {
      repCounted: false,
      angle: Math.round(angle),
      depthPct,
      phase: 'up',
      status: angle < cfg.upAngle - 10 ? 'Ko‘krakni pastroq tushiring' : 'Push-up boshlang!'
    };
  }

  // phase === 'down': wait for clean extension back up
  if (angle >= cfg.upAngle) {
    if (!bodyStraight) {
      state.upFrames = 0;
      return {
        repCounted: false,
        angle: Math.round(angle),
        depthPct,
        phase: 'down',
        status: 'Belni tekis tuting!'
      };
    }
    state.upFrames += 1;
    if (state.upFrames >= cfg.upDwellFrames) {
      state.upFrames = 0;
      state.phase = 'up';
      state.downEnteredAt = null;
      state.upShoulderY = shoulderY;

      if (nowMs - state.lastRepAt < cfg.minRepMs) {
        return {
          repCounted: false,
          angle: Math.round(angle),
          depthPct,
          phase: 'up',
          status: 'Biroz sekinroq va aniqroq!'
        };
      }

      state.lastRepAt = nowMs;
      state.repCount += 1;
      return {
        repCounted: true,
        angle: Math.round(angle),
        depthPct: 0,
        phase: 'up',
        status: 'Zo‘r! +1',
        anchor: { x: sh.x, y: sh.y }
      };
    }
  } else {
    state.upFrames = 0;
  }

  return {
    repCounted: false,
    angle: Math.round(angle),
    depthPct,
    phase: 'down',
    status: 'To‘liq ko‘tariling!'
  };
}
