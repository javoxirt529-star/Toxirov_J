import { GAME_CONFIG } from './gameConfig';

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
  minUpperArmDropRatio: number;
  minDownHoldMs: number;
  minRepMs: number;
  emaAlphaSlow: number;
  emaAlphaFast: number;
  maxAngleJumpDeg: number;
  downDwellFrames: number;
  upDwellFrames: number;
  poseLostResetMs: number;
  maxDownHoldMs: number;
}

export const DEFAULT_PUSHUP_CONFIG: PushupConfig = {
  minVisibility: 0.36,
  downAngle: 100,
  upAngle: 148,
  straightAngle: 138,
  // Allows horizontal side-view plank AND slightly angled floor phone/laptop webcams,
  // while blocking upright standing/sitting cheating.
  maxBodyTiltDeg: 52,
  // Real body must actually descend — prevents cheating by bending elbows while staying still.
  minShoulderDrop: 0.032,
  minUpperArmDropRatio: 0.22,
  minDownHoldMs: 110,
  minRepMs: 650,
  emaAlphaSlow: 0.28,
  emaAlphaFast: 0.52,
  maxAngleJumpDeg: 42,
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
  minDownAngle: number | null;
  maxUpAngle: number | null;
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
    repCount: 0,
    minDownAngle: null,
    maxUpAngle: null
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
  /** Clean-form crit metadata emitted when repCounted is true */
  isPerfect?: boolean;
  minDownDeg?: number;
  maxUpDeg?: number;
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

function segmentLen(a: PosePoint, b: PosePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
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
  state.minDownAngle = null;
  state.maxUpAngle = null;
}

/**
 * Hardened real-time MediaPipe Push-up frame processor.
 * - Averages both arms when clearly visible (eliminates single-side jitter)
 * - Adaptive EMA smoothing (steady at rest, fast on real movement) with outlier jump clamp
 * - Strictly requires BOTH elbow flexion AND vertical shoulder drop scaled to upper-arm length
 * - Rejects upright standing/sitting cheating, shallow half-reps, single-frame spikes, and rapid bounces
 * - Evaluates body straightness when ankles are visible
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
      status: 'Qo‘l va yelkalaringiz aniq ko‘rinsin'
    };
  }

  const leftVis = (vis(pose, IDX_LS) + vis(pose, IDX_LE) + vis(pose, IDX_LW)) / 3;
  const rightVis = (vis(pose, IDX_RS) + vis(pose, IDX_RE) + vis(pose, IDX_RW)) / 3;
  const useLeft = leftValid && (!rightValid || leftVis >= rightVis);

  const lAngle = leftValid ? angleAt(pose[IDX_LS], pose[IDX_LE], pose[IDX_LW]) : null;
  const rAngle = rightValid ? angleAt(pose[IDX_RS], pose[IDX_RE], pose[IDX_RW]) : null;

  const bothClear = leftValid && rightValid && Math.min(leftVis, rightVis) >= 0.48;
  const rawAngle = bothClear && lAngle !== null && rAngle !== null
    ? (lAngle + rAngle) / 2
    : useLeft ? (lAngle ?? rAngle ?? 0) : (rAngle ?? lAngle ?? 0);

  const sh = pose[useLeft ? IDX_LS : IDX_RS];
  const el = pose[useLeft ? IDX_LE : IDX_RE];
  const shoulderY = bothClear ? (pose[IDX_LS].y + pose[IDX_RS].y) / 2 : sh.y;
  const upperArmLen = bothClear
    ? (segmentLen(pose[IDX_LS], pose[IDX_LE]) + segmentLen(pose[IDX_RS], pose[IDX_RE])) / 2
    : segmentLen(sh, el);
  const requiredDrop = Math.max(cfg.minShoulderDrop, upperArmLen * cfg.minUpperArmDropRatio);

  const hipL = pose[IDX_LH];
  const hipR = pose[IDX_RH];
  const hip = vis(pose, IDX_LH) >= vis(pose, IDX_RH) ? hipL : hipR;
  const hasHip = Boolean(hip && (hip.visibility ?? 1) >= cfg.minVisibility);

  // Strict anti-upright guard (blocks standing/sitting arm-bends)
  if (hasHip && bodyTiltDeg(sh, hip) > cfg.maxBodyTiltDeg) {
    state.downFrames = 0;
    state.upFrames = 0;
    state.downEnteredAt = null;
    if (nowMs - state.lastSeenAt > 350) {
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

  // Outlier clamp + adaptive EMA smoothing
  if (state.smoothedAngle === null) {
    state.smoothedAngle = rawAngle;
  } else {
    const delta = rawAngle - state.smoothedAngle;
    const clamped =
      Math.abs(delta) > cfg.maxAngleJumpDeg
        ? state.smoothedAngle + Math.sign(delta) * cfg.maxAngleJumpDeg
        : rawAngle;
    const alpha = Math.abs(clamped - state.smoothedAngle) >= 8 ? cfg.emaAlphaFast : cfg.emaAlphaSlow;
    state.smoothedAngle = state.smoothedAngle + alpha * (clamped - state.smoothedAngle);
  }

  const angle = state.smoothedAngle;
  const depthPct = computeDepthPct(angle, cfg);

  // Optional body-straightness check when ankle is clearly visible
  let bodyStraight = true;
  const ankle = pose[useLeft ? IDX_LA : IDX_RA];
  if (hasHip && ankle && (ankle.visibility ?? 0) >= 0.5) {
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

    // Continuously track highest shoulder baseline while arms are straight near top
    if (angle >= cfg.upAngle - 12) {
      state.maxUpAngle = state.maxUpAngle === null ? angle : Math.max(state.maxUpAngle, angle);
      if (state.upShoulderY === null) {
        state.upShoulderY = shoulderY;
      } else if (shoulderY < state.upShoulderY) {
        state.upShoulderY = shoulderY;
      } else {
        // Gentle drift prevents stale baseline if player shifts slightly on the floor
        state.upShoulderY = state.upShoulderY + 0.05 * (shoulderY - state.upShoulderY);
      }
    } else if (state.upShoulderY === null) {
      state.upShoulderY = shoulderY;
    }

    if (angle <= cfg.downAngle) {
      const shoulderDrop = shoulderY - (state.upShoulderY ?? shoulderY);
      // STRICT anti-cheat: must lower shoulder relative to arm length — elbow curl alone won't count!
      if (shoulderDrop >= requiredDrop) {
        state.downFrames += 1;
        state.minDownAngle = state.minDownAngle === null ? angle : Math.min(state.minDownAngle, angle);
        if (state.downFrames >= cfg.downDwellFrames) {
          state.phase = 'down';
          state.downEnteredAt = nowMs;
          state.downFrames = 0;
          return {
            repCounted: false,
            angle: Math.round(angle),
            depthPct,
            phase: 'down',
            status: 'Endi to‘liq yuqoriga!'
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
        status: 'Ko‘krakni pastga tushiring!'
      };
    }

    state.downFrames = 0;
    return {
      repCounted: false,
      angle: Math.round(angle),
      depthPct,
      phase: 'up',
      status: angle < cfg.upAngle - 10 ? 'Pastroq tushing!' : 'Push-up boshlang!'
    };
  }

  // phase === 'down': track deepest elbow bend & wait for clean extension back up
  state.minDownAngle = state.minDownAngle === null ? angle : Math.min(state.minDownAngle, angle);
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
    state.maxUpAngle = state.maxUpAngle === null ? angle : Math.max(state.maxUpAngle, angle);
    if (state.upFrames >= cfg.upDwellFrames) {
      const heldLongEnough =
        state.downEnteredAt === null || nowMs - state.downEnteredAt >= cfg.minDownHoldMs;
      const minDownDeg = Math.round(state.minDownAngle ?? angle);
      const maxUpDeg = Math.round(Math.max(state.maxUpAngle ?? angle, angle));
      const isPerfect =
        minDownDeg <= GAME_CONFIG.perfectElbowDownMaxDeg &&
        maxUpDeg >= GAME_CONFIG.perfectElbowUpMinDeg;

      state.upFrames = 0;
      state.phase = 'up';
      state.downEnteredAt = null;
      state.upShoulderY = shoulderY;
      state.minDownAngle = null;
      state.maxUpAngle = angle;

      if (!heldLongEnough || nowMs - state.lastRepAt < cfg.minRepMs) {
        return {
          repCounted: false,
          angle: Math.round(angle),
          depthPct,
          phase: 'up',
          status: 'Sekinroq va toza bajaring!'
        };
      }

      state.lastRepAt = nowMs;
      state.repCount += 1;
      return {
        repCounted: true,
        angle: Math.round(angle),
        depthPct: 0,
        phase: 'up',
        status: isPerfect ? 'TOZA! ×2 KRIT!' : 'Zo‘r! +1',
        anchor: { x: sh.x, y: sh.y },
        isPerfect,
        minDownDeg,
        maxUpDeg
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
