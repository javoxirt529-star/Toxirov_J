import { supabase, configured } from './supabase';
import { demoRecordRep } from './demoStore';

export interface RepResult {
  session_reps: number;
  boss_defeated: boolean;
  boss_xp: number;
  currency: number;
  leveled_up: boolean;
  old_level: number;
  level: number;
  time_expired?: boolean;
  offline?: boolean;
}

interface QueuedRep {
  client_event_id: string;
  reps: number;
  boss_id: number;
  session_id: string | null;
  ts: string;
}

const QUEUE_KEY = 'pl_offline_reps';
const MAX_QUEUE = 200;

function makeEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function isOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export function onConnectivityChange(cb: (online: boolean) => void): () => void {
  const on = () => cb(true);
  const off = () => cb(false);
  window.addEventListener('online', on);
  window.addEventListener('offline', off);
  return () => {
    window.removeEventListener('online', on);
    window.removeEventListener('offline', off);
  };
}

function enqueue(bossId: number, sessionId: string | null) {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const arr = raw ? (JSON.parse(raw) as QueuedRep[]) : [];
    if (arr.length >= MAX_QUEUE) return;
    arr.push({
      client_event_id: makeEventId(),
      reps: 1,
      boss_id: bossId,
      session_id: sessionId,
      ts: new Date().toISOString()
    });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(arr));
  } catch {
    // ignore storage quota errors
  }
}

export async function recordRep({
  bossId,
  sessionId,
  damage = 1,
  targetHp
}: {
  bossId: number;
  sessionId: string | null;
  damage?: number;
  targetHp?: number;
}): Promise<RepResult> {
  if (!configured) {
    return demoRecordRep(bossId, damage, targetHp);
  }
  if (!isOnline()) {
    enqueue(bossId, sessionId);
    return {
      session_reps: 0,
      boss_defeated: false,
      boss_xp: 0,
      currency: 0,
      leveled_up: false,
      old_level: 1,
      level: 1,
      offline: true
    };
  }
  const { data, error } = await supabase.rpc('record_rep', {
    p_boss_id: bossId,
    p_session_id: sessionId
  });
  if (error) throw new Error(error.message);
  return data as RepResult;
}

export async function syncPending(): Promise<void> {
  if (!configured || !isOnline()) return;
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as (QueuedRep & { bossId?: number; sessionId?: string | null; at?: number })[];
    if (!Array.isArray(parsed) || !parsed.length) return;
    const batch: QueuedRep[] = parsed.slice(0, MAX_QUEUE).map((item) => ({
      client_event_id: item.client_event_id || makeEventId(),
      reps: typeof item.reps === 'number' && item.reps > 0 ? item.reps : 1,
      boss_id: typeof item.boss_id === 'number' ? item.boss_id : Number(item.bossId ?? 0),
      session_id: item.session_id ?? item.sessionId ?? null,
      ts: item.ts || new Date(item.at ?? Date.now()).toISOString()
    }));
    const { error } = await supabase.rpc('sync_offline_reps', { p_batch: batch });
    if (error) {
      // keep queue for retry when RPC fails
      return;
    }
    const remaining = parsed.slice(MAX_QUEUE);
    if (remaining.length > 0) {
      localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    } else {
      localStorage.removeItem(QUEUE_KEY);
    }
  } catch {
    // keep queue for retry
  }
}
