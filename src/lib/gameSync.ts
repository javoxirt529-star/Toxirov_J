export interface NormalizedDuelState {
  id: string;
  code: string;
  status: 'waiting' | 'active' | 'finished' | 'cancelled';
  target_reps: number;
  stake: number;
  host_id: string;
  guest_id: string | null;
  host_reps: number;
  guest_reps: number;
  host_name: string;
  guest_name: string | null;
  host_avatar_id?: string | null;
  guest_avatar_id?: string | null;
  host_level?: number;
  guest_level?: number;
  is_global?: boolean;
  winner_id: string | null;
}

export interface BattlePassRewardRow {
  level: number;
  free_currency: number;
  premium_currency: number;
  free_item_id: number | null;
  premium_item_id: number | null;
  is_milestone: boolean;
  milestone_name: string | null;
  reward_tier: string;
}

export interface DailyLoginStatus {
  streakDay: number;
  canClaim: boolean;
  claimedMilestones: number[];
}

function mapDuelStatus(raw: unknown): NormalizedDuelState['status'] {
  const s = typeof raw === 'string' ? raw.toLowerCase() : 'waiting';
  if (s === 'live' || s === 'countdown' || s === 'active') return 'active';
  if (s === 'finished') return 'finished';
  if (s === 'cancelled') return 'cancelled';
  return 'waiting';
}

/** Normalizes both flat phase26 duel JSON and legacy nested phase10 { duel, players } JSON. */
export function normalizeDuelState(raw: unknown): NormalizedDuelState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  // Legacy nested phase10 response: { duel: {...}, players: [...] }
  if (obj.duel && typeof obj.duel === 'object') {
    const d = obj.duel as Record<string, unknown>;
    const id = String(d.id ?? d.duel_id ?? '');
    if (!id) return null;
    const hostId = String(d.host_id ?? d.created_by ?? '');
    const players = Array.isArray(obj.players) ? (obj.players as Record<string, unknown>[]) : [];
    const hostPlayer = players.find((p) => String(p.user_id ?? '') === hostId) ?? players[0];
    const guestPlayer = players.find((p) => String(p.user_id ?? '') !== hostId) ?? null;

    return {
      id,
      code: String(d.code ?? ''),
      status: mapDuelStatus(d.status),
      target_reps: Number(d.target_reps ?? 20),
      stake: Number(d.stake ?? 0),
      host_id: hostId,
      guest_id: guestPlayer ? String(guestPlayer.user_id) : null,
      host_reps: Number(hostPlayer?.reps ?? 0),
      guest_reps: Number(guestPlayer?.reps ?? 0),
      host_name: String(hostPlayer?.full_name ?? hostPlayer?.username ?? 'Jangchi'),
      guest_name: guestPlayer ? String(guestPlayer.full_name ?? guestPlayer.username ?? 'Raqib') : null,
      host_avatar_id: hostPlayer?.avatar_id ? String(hostPlayer.avatar_id) : null,
      guest_avatar_id: guestPlayer?.avatar_id ? String(guestPlayer.avatar_id) : null,
      host_level: hostPlayer?.level != null ? Number(hostPlayer.level) : undefined,
      guest_level: guestPlayer?.level != null ? Number(guestPlayer.level) : undefined,
      is_global: Boolean(d.is_global),
      winner_id: d.winner_id ? String(d.winner_id) : null
    };
  }

  // Flat phase26 response
  const id = String(obj.id ?? obj.duel_id ?? '');
  if (!id) return null;

  return {
    id,
    code: String(obj.code ?? ''),
    status: mapDuelStatus(obj.status),
    target_reps: Number(obj.target_reps ?? 20),
    stake: Number(obj.stake ?? 0),
    host_id: String(obj.host_id ?? obj.created_by ?? ''),
    guest_id: obj.guest_id ? String(obj.guest_id) : null,
    host_reps: Number(obj.host_reps ?? 0),
    guest_reps: Number(obj.guest_reps ?? 0),
    host_name: String(obj.host_name ?? 'Jangchi'),
    guest_name: obj.guest_name ? String(obj.guest_name) : null,
    host_avatar_id: obj.host_avatar_id ? String(obj.host_avatar_id) : null,
    guest_avatar_id: obj.guest_avatar_id ? String(obj.guest_avatar_id) : null,
    host_level: obj.host_level != null ? Number(obj.host_level) : undefined,
    guest_level: obj.guest_level != null ? Number(obj.guest_level) : undefined,
    is_global: Boolean(obj.is_global),
    winner_id: obj.winner_id ? String(obj.winner_id) : null
  };
}

const RARITY_TO_TIER: Record<string, string> = {
  oddiy: 'common',
  common: 'common',
  noyob: 'rare',
  rare: 'rare',
  epik: 'epic',
  epic: 'epic',
  afsonaviy: 'legendary',
  legendary: 'legendary',
  mythic: 'mythic',
  limited: 'mythic'
};

const MILESTONE_LABELS: Record<number, string> = {
  10: 'Temir Nishi',
  25: 'Olov Belgisi',
  50: 'Kumush Toj',
  100: 'Yuzlik Afsona',
  200: 'Titan Ruhi',
  300: 'Osmon Zirhi',
  400: 'Qadimiy Qirol',
  500: 'Ajdaho Nafasi'
};

/**
 * Normalizes both demo Battle Pass rows (free_currency/premium_currency)
 * and live phase20 Supabase rows (rarity/type/amount/item_id/is_milestone).
 */
export function normalizeBattlePassRewards(rows: unknown[]): BattlePassRewardRow[] {
  const byLevel = new Map<number, BattlePassRewardRow>();

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const level = Number(r.level);
    if (!Number.isFinite(level) || level < 1) continue;

    // Already in frontend Reward shape
    if ('free_currency' in r || 'premium_currency' in r) {
      byLevel.set(level, {
        level,
        free_currency: Number(r.free_currency ?? 0),
        premium_currency: Number(r.premium_currency ?? 0),
        free_item_id: r.free_item_id != null ? Number(r.free_item_id) : null,
        premium_item_id: r.premium_item_id != null ? Number(r.premium_item_id) : null,
        is_milestone: Boolean(r.is_milestone),
        milestone_name: r.milestone_name ? String(r.milestone_name) : (MILESTONE_LABELS[level] ?? null),
        reward_tier: String(r.reward_tier ?? 'common').toLowerCase()
      });
      continue;
    }

    // Live phase20 DB row: { level, rarity, type, amount, item_id, is_milestone }
    const existing = byLevel.get(level) ?? {
      level,
      free_currency: 0,
      premium_currency: 0,
      free_item_id: null,
      premium_item_id: null,
      is_milestone: false,
      milestone_name: MILESTONE_LABELS[level] ?? null,
      reward_tier: 'common'
    };

    const isMs = Boolean(r.is_milestone);
    const type = String(r.type ?? 'currency');
    const amount = Number(r.amount ?? 0);
    const itemId = r.item_id != null ? Number(r.item_id) : null;
    const rarityRaw = String(r.rarity ?? 'oddiy').toLowerCase();
    const mappedTier = RARITY_TO_TIER[rarityRaw] ?? 'common';

    if (isMs) {
      existing.is_milestone = true;
      existing.reward_tier = mappedTier;
      if (type === 'currency') existing.premium_currency = Math.max(existing.premium_currency, amount);
      if (type === 'item' && itemId !== null) existing.premium_item_id = itemId;
      // Ensure milestone card also displays on free track when only one row exists
      if (existing.free_currency === 0 && type === 'currency') existing.free_currency = amount;
      if (existing.free_item_id === null && type === 'item' && itemId !== null) existing.free_item_id = itemId;
    } else {
      if (existing.reward_tier === 'common') existing.reward_tier = mappedTier;
      if (type === 'currency') {
        existing.free_currency = Math.max(existing.free_currency, amount);
        if (existing.premium_currency === 0) existing.premium_currency = Math.round(amount * 2);
      }
      if (type === 'item' && itemId !== null) existing.free_item_id = itemId;
    }

    byLevel.set(level, existing);
  }

  return Array.from(byLevel.values()).sort((a, b) => a.level - b.level);
}

/** Normalizes live get_daily_login_status() RPC output (phase22 & phase26). */
export function normalizeDailyLoginStatus(raw: unknown): DailyLoginStatus {
  if (!raw || typeof raw !== 'object') {
    return { streakDay: 0, canClaim: true, claimedMilestones: [] };
  }
  const obj = raw as Record<string, unknown>;
  const claimedToday = Boolean(obj.claimed_today);
  const canClaim = typeof obj.can_claim === 'boolean' ? obj.can_claim : !claimedToday;
  const streakDay = Math.max(0, Number(obj.streak_day ?? 0));

  let claimedMilestones: number[] = [];
  if (Array.isArray(obj.claimed_milestones)) {
    claimedMilestones = obj.claimed_milestones
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n > 0);
  } else if (Array.isArray(obj.milestones)) {
    claimedMilestones = obj.milestones
      .filter((m) => m && typeof m === 'object' && Boolean((m as Record<string, unknown>).claimed))
      .map((m) => Number((m as Record<string, unknown>).day))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  return { streakDay, canClaim, claimedMilestones };
}
