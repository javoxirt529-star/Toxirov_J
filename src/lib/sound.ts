import { getSoundEnabled } from './settings';

let audioCtx: AudioContext | null = null;

function ctx(): AudioContext | null {
  if (!getSoundEnabled() || typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(freq: number, duration: number, type: OscillatorType = 'triangle', gainPeak = 0.08, endFreq?: number, delay = 0) {
  const c = ctx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTick(): void {
  tone(620, 0.045, 'sine', 0.04, 480);
}

export function playRep(): void {
  const jitter = 0.94 + Math.random() * 0.12;
  tone(220 * jitter, 0.09, 'triangle', 0.11, 110 * jitter);
  tone(520 * jitter, 0.08, 'sine', 0.06, 680 * jitter, 0.02);
}

export function playBossWin(): void {
  tone(392, 0.18, 'triangle', 0.09, undefined, 0);
  tone(493.88, 0.18, 'triangle', 0.09, undefined, 0.12);
  tone(587.33, 0.22, 'triangle', 0.1, undefined, 0.24);
  tone(783.99, 0.45, 'triangle', 0.11, undefined, 0.36);
}

export function playLevelUp(): void {
  tone(440, 0.12, 'sine', 0.08, undefined, 0);
  tone(554.37, 0.12, 'sine', 0.08, undefined, 0.09);
  tone(659.25, 0.15, 'sine', 0.09, undefined, 0.18);
  tone(880, 0.35, 'triangle', 0.1, undefined, 0.27);
}

export function playCrit(): void {
  tone(320, 0.07, 'sawtooth', 0.07, 140);
  tone(780, 0.11, 'triangle', 0.09, 1080, 0.02);
}

export function playRage(): void {
  tone(150, 0.25, 'sawtooth', 0.08, 70);
  tone(110, 0.35, 'triangle', 0.07, 55, 0.12);
}

export function playBonusClaim(): void {
  tone(523.25, 0.11, 'sine', 0.09, undefined, 0);
  tone(659.25, 0.11, 'sine', 0.09, undefined, 0.08);
  tone(783.99, 0.14, 'triangle', 0.1, undefined, 0.16);
  tone(1046.5, 0.32, 'triangle', 0.11, undefined, 0.24);
}

